import { isValidObjectId, Types } from "mongoose";

import Hospital from "../hospitals/hospital.model";
import OPDRegistration from "../opd-registrations/opd-registration.model";
import PatientQueue from "../patient-queue/patient-queue.model";
import ConsultationStatus from "../hospital-consultations/consultation.model";

type DashboardFilters = {
  fromDate?: string;
  toDate?: string;
  doctorId?: string;
  departmentName?: string;
};

const createError = (message: string, statusCode = 400) => {
  const error = new Error(message) as Error & { statusCode: number };
  error.statusCode = statusCode;
  return error;
};

const getHospitalId = async (ownerId: string) => {
  if (!isValidObjectId(ownerId)) {
    throw createError("Invalid authenticated user", 401);
  }

  const hospital = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  }).select("_id");

  if (!hospital) {
    throw createError("Hospital not found for this user", 404);
  }

  return hospital._id;
};

const getDateRange = (filters: DashboardFilters) => {
  const from = filters.fromDate ? new Date(filters.fromDate) : new Date();
  const to = filters.toDate ? new Date(filters.toDate) : new Date();

  if (Number.isNaN(from.getTime())) throw createError("Invalid fromDate");
  if (Number.isNaN(to.getTime())) throw createError("Invalid toDate");

  from.setHours(0, 0, 0, 0);
  to.setHours(23, 59, 59, 999);

  if (from > to) throw createError("fromDate cannot be after toDate");

  return { from, to };
};

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getDoctorFilter = (doctorId?: string) => {
  if (!doctorId) return undefined;
  if (!isValidObjectId(doctorId)) throw createError("Invalid doctor ID");
  return new Types.ObjectId(doctorId);
};

export const getOPDManagementDashboard = async (
  ownerId: string,
  filters: DashboardFilters = {},
) => {
  const hospitalId = await getHospitalId(ownerId);
  const { from, to } = getDateRange(filters);
  const doctorObjectId = getDoctorFilter(filters.doctorId);

  const registrationQuery: Record<string, any> = {
    hospitalId,
    registrationDate: { $gte: from, $lte: to },
  };
  const queueQuery: Record<string, any> = {
    hospitalId,
    queueDate: { $gte: from, $lte: to },
  };
  const consultationQuery: Record<string, any> = {
    hospitalId,
    consultationDate: { $gte: from, $lte: to },
  };

  if (doctorObjectId) {
    registrationQuery.doctorId = doctorObjectId;
    queueQuery.doctorId = doctorObjectId;
    consultationQuery.doctorId = doctorObjectId;
  }

  if (filters.departmentName?.trim()) {
    const departmentRegex = new RegExp(escapeRegex(filters.departmentName.trim()), "i");
    registrationQuery.departmentName = departmentRegex;
    queueQuery.departmentName = departmentRegex;
    // Existing consultation model stores departmentId, not departmentName.
    // Department filtering is therefore applied to registration and queue records.
  }

  const [
    registrationStats,
    queueStats,
    consultationStats,
    distinctRegistrationPatients,
    distinctQueuePatients,
    recentRegistrations,
    recentQueue,
    doctorRows,
    departmentRows,
    dailyRegistrationRows,
  ] = await Promise.all([
    OPDRegistration.aggregate([
      { $match: registrationQuery },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          registered: {
            $sum: { $cond: [{ $eq: ["$status", "REGISTERED"] }, 1, 0] },
          },
          cancelled: {
            $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] },
          },
        },
      },
    ]),
    PatientQueue.aggregate([
      { $match: queueQuery },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          waiting: {
            $sum: { $cond: [{ $eq: ["$status", "WAITING"] }, 1, 0] },
          },
          inConsultation: {
            $sum: { $cond: [{ $eq: ["$status", "IN_CONSULTATION"] }, 1, 0] },
          },
          completed: {
            $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] },
          },
          skipped: {
            $sum: { $cond: [{ $eq: ["$status", "SKIPPED"] }, 1, 0] },
          },
          cancelled: {
            $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] },
          },
          urgent: {
            $sum: { $cond: [{ $in: ["$priority", ["URGENT", "EMERGENCY"]] }, 1, 0] },
          },
        },
      },
    ]),
    ConsultationStatus.aggregate([
      { $match: consultationQuery },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          draft: { $sum: { $cond: [{ $eq: ["$status", "DRAFT"] }, 1, 0] } },
          inProgress: { $sum: { $cond: [{ $eq: ["$status", "IN_PROGRESS"] }, 1, 0] } },
          completed: { $sum: { $cond: [{ $eq: ["$status", "COMPLETED"] }, 1, 0] } },
          cancelled: { $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] } },
        },
      },
    ]),
    OPDRegistration.distinct("patientId", registrationQuery),
    PatientQueue.distinct("patientId", queueQuery),
    OPDRegistration.find(registrationQuery)
      .populate({ path: "patientId", select: "_id uhid firstName lastName phone gender" })
      .populate({ path: "doctorId", select: "_id doctorCode firstName lastName specialization" })
      .sort({ registrationDate: -1 })
      .limit(10)
      .lean(),
    PatientQueue.find(queueQuery)
      .populate({ path: "patientId", select: "_id uhid firstName lastName phone gender" })
      .populate({ path: "doctorId", select: "_id doctorCode firstName lastName specialization" })
      .sort({ priority: -1, tokenNumber: 1 })
      .limit(10)
      .lean(),
    OPDRegistration.aggregate([
      { $match: registrationQuery },
      {
        $group: {
          _id: "$doctorId",
          totalPatients: { $sum: 1 },
          completed: {
            $sum: { $cond: [{ $eq: ["$status", "REGISTERED"] }, 1, 0] },
          },
        },
      },
      { $sort: { totalPatients: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: "hospitaldoctors",
          localField: "_id",
          foreignField: "_id",
          as: "doctor",
        },
      },
      { $unwind: { path: "$doctor", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          doctorId: "$_id",
          doctorCode: "$doctor.doctorCode",
          doctorName: {
            $trim: {
              input: {
                $concat: [
                  { $ifNull: ["$doctor.firstName", ""] },
                  " ",
                  { $ifNull: ["$doctor.lastName", ""] },
                ],
              },
            },
          },
          specialization: "$doctor.specialization",
          totalPatients: 1,
          registered: "$completed",
        },
      },
    ]),
    OPDRegistration.aggregate([
      { $match: { ...registrationQuery, departmentName: { $exists: true, $ne: "" } } },
      {
        $group: {
          _id: "$departmentName",
          totalPatients: { $sum: 1 },
          registered: {
            $sum: { $cond: [{ $eq: ["$status", "REGISTERED"] }, 1, 0] },
          },
          cancelled: {
            $sum: { $cond: [{ $eq: ["$status", "CANCELLED"] }, 1, 0] },
          },
        },
      },
      { $sort: { totalPatients: -1 } },
      { $limit: 10 },
      {
        $project: {
          _id: 0,
          departmentName: "$_id",
          totalPatients: 1,
          registered: 1,
          cancelled: 1,
        },
      },
    ]),
    OPDRegistration.aggregate([
      { $match: registrationQuery },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$registrationDate" },
          },
          registrations: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, date: "$_id", registrations: 1 } },
    ]),
  ]);

  const registrations = registrationStats[0] || {
    total: 0,
    registered: 0,
    cancelled: 0,
  };
  const queue = queueStats[0] || {
    total: 0,
    waiting: 0,
    inConsultation: 0,
    completed: 0,
    skipped: 0,
    cancelled: 0,
    urgent: 0,
  };
  const consultations = consultationStats[0] || {
    total: 0,
    draft: 0,
    inProgress: 0,
    completed: 0,
    cancelled: 0,
  };

  const uniquePatients = new Set([
    ...distinctRegistrationPatients.map(String),
    ...distinctQueuePatients.map(String),
  ]);

  return {
    filters: {
      fromDate: from.toISOString(),
      toDate: to.toISOString(),
      doctorId: filters.doctorId || null,
      departmentName: filters.departmentName || null,
    },
    summary: {
      totalOPDPatients: uniquePatients.size,
      totalRegistrations: registrations.total,
      activeRegistrations: registrations.registered,
      cancelledRegistrations: registrations.cancelled,
      totalQueueEntries: queue.total,
      waitingPatients: queue.waiting,
      patientsInConsultation: queue.inConsultation,
      queueCompleted: queue.completed,
      skippedPatients: queue.skipped,
      cancelledQueueEntries: queue.cancelled,
      urgentQueuePatients: queue.urgent,
      totalConsultations: consultations.total,
      draftConsultations: consultations.draft,
      inProgressConsultations: consultations.inProgress,
      completedConsultations: consultations.completed,
      cancelledConsultations: consultations.cancelled,
    },
    doctorWise: doctorRows,
    departmentWise: departmentRows,
    dailyRegistrations: dailyRegistrationRows,
    recentRegistrations,
    patientQueue: recentQueue,
  };
};
