import mongoose, { Types } from "mongoose";
import Consultation from "./consultation.model";
import { ConsultationPayload, validateConsultationUpdate } from "./consultation.validation";
import { notifyModuleEventSafely } from "../notifications/notification.service";

type ServiceError = Error & { statusCode?: number };

const fail = (message: string, statusCode = 400): ServiceError =>
  Object.assign(new Error(message), { statusCode });

const getHospitalId = async (ownerId: string): Promise<Types.ObjectId> => {
  if (!Types.ObjectId.isValid(ownerId)) throw fail("Invalid authenticated user", 401);

  // The Hospital model is expected to be registered by the application's existing hospital module.
  const Hospital = mongoose.model("Hospital");
  const hospital = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  }).select("_id");

  if (!hospital) throw fail("Hospital profile not found for this user", 404);
  return hospital._id as Types.ObjectId;
};

const ensureRelatedRecords = async (
  patientId: string,
  doctorId: string,
  departmentId: string | undefined,
  hospitalId: Types.ObjectId,
) => {
  const Patient = mongoose.model("HospitalPatient");
  const Doctor = mongoose.model("HospitalDoctor");

  const [patient, doctor] = await Promise.all([
    Patient.findOne({ _id: patientId, hospitalId }).select("_id"),
    Doctor.findOne({ _id: doctorId, hospitalId }).select("_id departmentId"),
  ]);

  if (!patient) throw fail("Patient not found in this hospital", 404);
  if (!doctor) throw fail("Doctor not found in this hospital", 404);

  if (departmentId && doctor.departmentId && String(doctor.departmentId) !== departmentId) {
    throw fail("Selected department does not match the doctor's department", 400);
  }
};

const populateConsultation = (query: any) =>
  query
    .populate("patientId", "uhid firstName lastName name phone phones")
    .populate("doctorId", "firstName lastName doctorCode specialization")
    .populate("departmentId", "name departmentName")
    .populate("appointmentId");

export const createConsultation = async (ownerId: string, payload: ConsultationPayload) => {
  const hospitalId = await getHospitalId(ownerId);

  await ensureRelatedRecords(payload.patientId, payload.doctorId, payload.departmentId, hospitalId);

  const exists = await Consultation.findOne({
    hospitalId,
    appointmentId: payload.appointmentId,
  }).select("_id");
  if (exists) throw fail("A consultation already exists for this appointment", 409);

  const created = await Consultation.create({
    ...payload,
    hospitalId,
    appointmentId: new Types.ObjectId(payload.appointmentId),
    patientId: new Types.ObjectId(payload.patientId),
    doctorId: new Types.ObjectId(payload.doctorId),
    departmentId: payload.departmentId ? new Types.ObjectId(payload.departmentId) : undefined,
    consultationDate: payload.consultationDate ? new Date(payload.consultationDate) : new Date(),
    followUpDate: payload.followUpDate ? new Date(payload.followUpDate) : undefined,
    createdBy: new Types.ObjectId(ownerId),
  });

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "OPD_CONSULTATION",
    event: "CREATE",
    recordId: String(created._id),
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "New OPD Consultation",
    message: "A new OPD consultation has been created.",
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/opd-consultations/${created._id}`,
    assignedDoctorId: String(created.doctorId),
    metadata: {
      patientId: String(created.patientId),
      appointmentId: String(created.appointmentId),
    },
  });

  return populateConsultation(Consultation.findOne({ _id: created._id, hospitalId }));
};

export const getConsultations = async (
  ownerId: string,
  options: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    patientId?: string;
    doctorId?: string;
    from?: string;
    to?: string;
  } = {},
) => {
  const hospitalId = await getHospitalId(ownerId);
  const page = Math.max(1, Number(options.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(options.limit) || 10));
  const filter: Record<string, any> = { hospitalId };

  if (options.status) filter.status = options.status;
  if (options.patientId && Types.ObjectId.isValid(options.patientId)) {
    filter.patientId = new Types.ObjectId(options.patientId);
  }
  if (options.doctorId && Types.ObjectId.isValid(options.doctorId)) {
    filter.doctorId = new Types.ObjectId(options.doctorId);
  }
  if (options.from || options.to) {
    filter.consultationDate = {};
    if (options.from) filter.consultationDate.$gte = new Date(options.from);
    if (options.to) {
      const end = new Date(options.to);
      end.setHours(23, 59, 59, 999);
      filter.consultationDate.$lte = end;
    }
  }

  if (options.search?.trim()) {
    const term = options.search.trim();
    const Patient = mongoose.model("HospitalPatient");
    const patients = await Patient.find({
      hospitalId,
      $or: [
        { uhid: { $regex: term, $options: "i" } },
        { firstName: { $regex: term, $options: "i" } },
        { lastName: { $regex: term, $options: "i" } },
        { name: { $regex: term, $options: "i" } },
      ],
    }).select("_id");
    const patientIds = patients.map((patient: any) => patient._id);
    filter.$or = [
      { chiefComplaint: { $regex: term, $options: "i" } },
      { diagnosis: { $regex: term, $options: "i" } },
      { patientId: { $in: patientIds } },
    ];
  }

  const [records, totalRecords] = await Promise.all([
    populateConsultation(
      Consultation.find(filter)
        .sort({ consultationDate: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ),
    Consultation.countDocuments(filter),
  ]);

  return {
    data: records,
    pagination: {
      currentPage: page,
      limit,
      totalRecords,
      totalPages: Math.ceil(totalRecords / limit),
    },
  };
};

export const getConsultationById = async (ownerId: string, consultationId: string) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!Types.ObjectId.isValid(consultationId)) throw fail("Invalid consultation ID");
  const record = await populateConsultation(
    Consultation.findOne({ _id: consultationId, hospitalId }),
  );
  if (!record) throw fail("Consultation not found", 404);
  return record;
};

export const updateConsultation = async (
  ownerId: string,
  consultationId: string,
  body: unknown,
) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!Types.ObjectId.isValid(consultationId)) throw fail("Invalid consultation ID");

  const updates = validateConsultationUpdate(body);
  if (updates.vitals && typeof updates.vitals === "object") {
    const vitals = updates.vitals as Record<string, unknown>;
    const numericFields: Record<string, [number, number]> = {
      bloodPressureSystolic: [0, 300],
      bloodPressureDiastolic: [0, 200],
      pulse: [0, 300],
      temperature: [0, 50],
      spo2: [0, 100],
      respiratoryRate: [0, 100],
      height: [0, 300],
      weight: [0, 500],
      bmi: [0, 150],
    };
    for (const [key, [min, max]] of Object.entries(numericFields)) {
      const value = vitals[key];
      if (value !== undefined && value !== null && value !== "") {
        const n = Number(value);
        if (!Number.isFinite(n) || n < min || n > max) {
          throw fail(`${key} must be between ${min} and ${max}`);
        }
        vitals[key] = n;
      }
    }
  }

  const record = await Consultation.findOneAndUpdate(
    { _id: consultationId, hospitalId },
    { $set: { ...updates, updatedBy: new Types.ObjectId(ownerId) } },
    { new: true, runValidators: true },
  );
  if (!record) throw fail("Consultation not found", 404);

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "OPD_CONSULTATION",
    event:
      updates.status === "COMPLETED"
        ? "COMPLETE"
        : updates.status === "CANCELLED"
          ? "CANCEL"
          : "UPDATE",
    recordId: String(record._id),
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title:
      updates.status === "COMPLETED"
        ? "OPD Consultation Completed"
        : updates.status === "CANCELLED"
          ? "OPD Consultation Cancelled"
          : "OPD Consultation Updated",
    message: `OPD consultation ${String(record._id)} was ${updates.status === "COMPLETED" ? "completed" : updates.status === "CANCELLED" ? "cancelled" : "updated"}.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/opd-consultations/${record._id}`,
    assignedDoctorId: String(record.doctorId),
    metadata: { patientId: String(record.patientId), status: String(record.status) },
  });

  return populateConsultation(Consultation.findById(record._id));
};

export const deleteConsultation = async (ownerId: string, consultationId: string) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!Types.ObjectId.isValid(consultationId)) throw fail("Invalid consultation ID");
  const record = await Consultation.findOneAndDelete({ _id: consultationId, hospitalId });
  if (!record) throw fail("Consultation not found", 404);

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "OPD_CONSULTATION",
    event: "DELETE",
    recordId: consultationId,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "OPD Consultation Deleted",
    message: `OPD consultation ${consultationId} was deleted.`,
    priority: "HIGH",
    actionUrl: "/dashboard/hospital/opd-consultations",
    assignedDoctorId: String(record.doctorId),
    metadata: { patientId: String(record.patientId) },
  });

  return { message: "Consultation deleted successfully" };
};
