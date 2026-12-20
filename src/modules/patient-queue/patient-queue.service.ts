import { Types } from "mongoose";
import PatientQueue from "./patient-queue.model";
import Hospital from "../hospitals/hospital.model";
import HospitalPatient from "../hospital-patients/patient.model";
import HospitalDoctor from "../hospital-doctors/doctor.model";
import { CreatePatientQueueInput, isValidObjectId } from "./patient-queue.validation";
import { notifyModuleEvent } from "../notifications/notification.service";

const createError = (message: string, statusCode = 400) => {
  const error = new Error(message) as Error & { statusCode: number };
  error.statusCode = statusCode;
  return error;
};

const getHospitalId = async (ownerId: string) => {
  if (!isValidObjectId(ownerId)) throw createError("Invalid authenticated user", 401);
  const hospital = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  }).select("_id");
  if (!hospital) throw createError("Hospital not found for this user", 404);
  return hospital._id;
};

const getDateRange = (date: Date) => {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return { start, end };
};

const validatePatientAndDoctor = async (
  patientId: string,
  doctorId: string,
  hospitalId: Types.ObjectId,
) => {
  if (!isValidObjectId(patientId)) throw createError("Invalid patient ID");
  if (!isValidObjectId(doctorId)) throw createError("Invalid doctor ID");

  const [patient, doctor] = await Promise.all([
    HospitalPatient.findOne({ _id: new Types.ObjectId(patientId), hospitalId }).select(
      "_id uhid firstName lastName phone status",
    ),
    HospitalDoctor.findOne({ _id: new Types.ObjectId(doctorId), hospitalId }).select(
      "_id doctorCode firstName lastName specialization status",
    ),
  ]);
  if (!patient) throw createError("Patient not found in this hospital", 404);
  if (!doctor) throw createError("Doctor not found in this hospital", 404);
  return { patient, doctor };
};

// Token allocation is scoped to the hospital and local queue date.
// For high-concurrency deployments, replace this with an atomic counter collection.
const generateTokenNumber = async (hospitalId: Types.ObjectId, queueDate: Date) => {
  const { start, end } = getDateRange(queueDate);
  const latest = await PatientQueue.findOne({
    hospitalId,
    queueDate: { $gte: start, $lte: end },
  })
    .sort({ tokenNumber: -1 })
    .select("tokenNumber")
    .lean<{ tokenNumber?: number }>();
  return (latest?.tokenNumber || 0) + 1;
};

export const createPatientQueue = async (ownerId: string, payload: CreatePatientQueueInput) => {
  const hospitalId = await getHospitalId(ownerId);
  await validatePatientAndDoctor(payload.patientId, payload.doctorId, hospitalId);

  const queueDate = payload.queueDate ? new Date(payload.queueDate) : new Date();
  const { start } = getDateRange(queueDate);
  const tokenNumber = await generateTokenNumber(hospitalId, queueDate);

  const queue = await PatientQueue.create({
    hospitalId,
    patientId: new Types.ObjectId(payload.patientId),
    doctorId: new Types.ObjectId(payload.doctorId),
    tokenNumber,
    queueDate: start,
    visitType: payload.visitType || "WALK_IN",
    departmentName: payload.departmentName?.trim(),
    chiefComplaint: payload.chiefComplaint?.trim(),
    priority: payload.priority || "NORMAL",
    status: "WAITING",
    notes: payload.notes?.trim(),
    createdBy: new Types.ObjectId(ownerId),
  });

  const populatedQueue = await PatientQueue.findOne({ _id: queue._id, hospitalId })
    .populate({ path: "patientId", select: "_id uhid firstName lastName phone gender" })
    .populate({
      path: "doctorId",
      select: "_id doctorCode firstName lastName specialization qualification",
    })
    .lean();

  safeQueueNotification({
    hospitalId,
    recordId: String(queue._id),
    senderId: ownerId,
    event: "CREATE",
    doctorId: String(queue.doctorId),
    message: `Patient queue entry ${queue.tokenNumber} was created.`,
  });

  return populatedQueue;
};

export const getPatientQueues = async (
  ownerId: string,
  filters: {
    page: number;
    limit: number;
    search?: string;
    status?: string;
    patientId?: string;
    doctorId?: string;
    visitType?: string;
    priority?: string;
    queueDate?: string;
  },
) => {
  const hospitalId = await getHospitalId(ownerId);
  const { page, limit, search, status, patientId, doctorId, visitType, priority, queueDate } =
    filters;
  const query: Record<string, any> = { hospitalId };

  if (status) query.status = status;
  if (visitType) query.visitType = visitType;
  if (priority) query.priority = priority;

  if (patientId) {
    if (!isValidObjectId(patientId)) throw createError("Invalid patient ID");
    query.patientId = new Types.ObjectId(patientId);
  }
  if (doctorId) {
    if (!isValidObjectId(doctorId)) throw createError("Invalid doctor ID");
    query.doctorId = new Types.ObjectId(doctorId);
  }
  if (queueDate) {
    const date = new Date(queueDate);
    if (Number.isNaN(date.getTime())) throw createError("Invalid queueDate");
    const { start, end } = getDateRange(date);
    query.queueDate = { $gte: start, $lte: end };
  }

  if (search?.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    const patients = await HospitalPatient.find({
      hospitalId,
      $or: [{ uhid: regex }, { firstName: regex }, { lastName: regex }, { phone: regex }],
    }).select("_id");
    query.$or = [
      { patientId: { $in: patients.map((p) => p._id) } },
      ...(Number.isFinite(Number(search)) ? [{ tokenNumber: Number(search) }] : []),
    ];
  }

  const currentPage = Math.max(1, page || 1);
  const currentLimit = Math.min(100, Math.max(1, limit || 10));
  const skip = (currentPage - 1) * currentLimit;

  const [items, total] = await Promise.all([
    PatientQueue.find(query)
      .populate({ path: "patientId", select: "_id uhid firstName lastName phone gender" })
      .populate({
        path: "doctorId",
        select: "_id doctorCode firstName lastName specialization qualification",
      })
      .sort({ priority: -1, tokenNumber: 1, createdAt: 1 })
      .skip(skip)
      .limit(currentLimit)
      .lean(),
    PatientQueue.countDocuments(query),
  ]);

  return {
    data: items,
    pagination: {
      total,
      page: currentPage,
      limit: currentLimit,
      totalPages: Math.ceil(total / currentLimit),
    },
  };
};

export const getPatientQueueById = async (ownerId: string, queueId: string) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidObjectId(queueId)) throw createError("Invalid patient queue ID");
  const queue = await PatientQueue.findOne({ _id: new Types.ObjectId(queueId), hospitalId })
    .populate("patientId")
    .populate("doctorId")
    .lean();
  if (!queue) throw createError("Patient queue entry not found", 404);
  return queue;
};

export const updatePatientQueue = async (
  ownerId: string,
  queueId: string,
  payload: Partial<CreatePatientQueueInput> & { status?: string },
) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidObjectId(queueId)) throw createError("Invalid patient queue ID");
  const queue = await PatientQueue.findOne({ _id: new Types.ObjectId(queueId), hospitalId });
  if (!queue) throw createError("Patient queue entry not found", 404);
  if (["COMPLETED", "CANCELLED", "SKIPPED"].includes(queue.status)) {
    throw createError("Closed queue entries cannot be edited", 409);
  }

  const patientId = payload.patientId || String(queue.patientId);
  const doctorId = payload.doctorId || String(queue.doctorId);
  await validatePatientAndDoctor(patientId, doctorId, hospitalId);

  if (payload.patientId) queue.patientId = new Types.ObjectId(payload.patientId);
  if (payload.doctorId) queue.doctorId = new Types.ObjectId(payload.doctorId);
  if (payload.queueDate) {
    const date = new Date(payload.queueDate);
    queue.queueDate = getDateRange(date).start;
  }
  if (payload.visitType !== undefined) queue.visitType = payload.visitType;
  if (payload.departmentName !== undefined) queue.departmentName = payload.departmentName.trim();
  if (payload.chiefComplaint !== undefined) queue.chiefComplaint = payload.chiefComplaint.trim();
  if (payload.priority !== undefined) queue.priority = payload.priority;
  if (payload.notes !== undefined) queue.notes = payload.notes.trim();
  if (payload.status !== undefined) {
    queue.status = payload.status as typeof queue.status;
    if (payload.status === "IN_CONSULTATION" && !queue.consultationStartedAt) {
      queue.consultationStartedAt = new Date();
    }
    if (payload.status === "COMPLETED") queue.completedAt = new Date();
  }
  queue.updatedBy = new Types.ObjectId(ownerId);
  await queue.save();

  const updatedQueue = await PatientQueue.findOne({ _id: queue._id, hospitalId })
    .populate("patientId")
    .populate("doctorId")
    .lean();

  safeQueueNotification({
    hospitalId,
    recordId: String(queue._id),
    senderId: ownerId,
    event: "STATUS_CHANGE",
    doctorId: String(queue.doctorId),
    message: `Patient queue entry ${queue.tokenNumber} status changed to ${queue.status}.`,
  });

  return updatedQueue;
};

export const deletePatientQueue = async (ownerId: string, queueId: string) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidObjectId(queueId)) throw createError("Invalid patient queue ID");
  const deleted = await PatientQueue.findOneAndDelete({
    _id: new Types.ObjectId(queueId),
    hospitalId,
  });
  if (!deleted) throw createError("Patient queue entry not found", 404);

  safeQueueNotification({
    hospitalId,
    recordId: queueId,
    senderId: ownerId,
    event: "DELETE",
    doctorId: String(deleted.doctorId),
    message: `Patient queue entry ${deleted.tokenNumber} was deleted.`,
  });

  return { message: "Patient queue entry deleted successfully" };
};

export const callNextPatient = async (ownerId: string, doctorId?: string) => {
  const hospitalId = await getHospitalId(ownerId);
  const today = getDateRange(new Date());
  const query: Record<string, any> = {
    hospitalId,
    queueDate: { $gte: today.start, $lte: today.end },
    status: "WAITING",
  };
  if (doctorId) {
    if (!isValidObjectId(doctorId)) throw createError("Invalid doctor ID");
    query.doctorId = new Types.ObjectId(doctorId);
  }
  const queue = await PatientQueue.findOneAndUpdate(
    query,
    {
      $set: {
        status: "IN_CONSULTATION",
        calledAt: new Date(),
        consultationStartedAt: new Date(),
        updatedBy: new Types.ObjectId(ownerId),
      },
    },
    { new: true, sort: { priority: -1, tokenNumber: 1, createdAt: 1 } },
  )
    .populate("patientId")
    .populate("doctorId")
    .lean();

  if (!queue) throw createError("No waiting patients found", 404);

  const calledQueue = queue as any;
  safeQueueNotification({
    hospitalId,
    recordId: String(calledQueue._id),
    senderId: ownerId,
    event: "STATUS_CHANGE",
    doctorId: String(calledQueue.doctorId),
    message: `Patient queue entry ${calledQueue.tokenNumber} was called and moved to consultation.`,
  });

  return queue;
};

const safeQueueNotification = async (input: {
  hospitalId: Types.ObjectId;
  recordId: string;
  senderId: string;
  event: "CREATE" | "UPDATE" | "DELETE" | "STATUS_CHANGE";
  doctorId?: string;
  patientName?: string;
  message: string;
}) => {
  try {
    await notifyModuleEvent({
      hospitalId: String(input.hospitalId),
      module: "PATIENT_QUEUE",
      event: input.event,
      recordId: input.recordId,
      senderId: input.senderId,
      senderType: "HOSPITAL_USER",
      title: input.event === "DELETE" ? "Patient Queue Entry Deleted" : "Patient Queue Updated",
      message: input.message,
      priority: "HIGH",
      actionUrl: "/dashboard/hospital/patient-queue",
      assignedDoctorId: input.doctorId,
      metadata: input.patientName ? { patientName: input.patientName } : {},
    });
  } catch (error) {
    console.error("Patient queue notification failed:", error);
  }
};
