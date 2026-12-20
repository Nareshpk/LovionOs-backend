import { Types } from "mongoose";
import MedicalReport, { MedicalReportStatus } from "./medical-report.model";
import Hospital from "../hospitals/hospital.model";
import HospitalPatient from "../hospital-patients/patient.model";
import { CreateMedicalReportInput, isValidObjectId } from "./medical-report.validation";

const createError = (message: string, statusCode = 400) => {
  const error = new Error(message) as Error & { statusCode: number };
  error.statusCode = statusCode;
  return error;
};

// Follow the same ownership convention as your OPD module:
// authenticated ownerId -> Hospital.ownerId -> hospital._id.
const getHospitalId = async (ownerId: string): Promise<Types.ObjectId> => {
  if (!isValidObjectId(ownerId)) throw createError("Invalid authenticated user ID", 401);

  const hospital = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  }).select("_id");

  if (!hospital) throw createError("Hospital not found for this user", 404);
  return hospital._id as Types.ObjectId;
};

const generateReportNumber = () => {
  const now = new Date();
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const random = Math.floor(100000 + Math.random() * 900000);
  return `MR-${date}-${random}`;
};

const validatePatient = async (patientId: string, hospitalId: Types.ObjectId) => {
  if (!isValidObjectId(patientId)) throw createError("Invalid patient ID");
  const patient = await HospitalPatient.findOne({
    _id: new Types.ObjectId(patientId),
    hospitalId,
  }).select("_id");
  if (!patient) throw createError("Patient not found in this hospital", 404);
};

const safeUserId = (ownerId: string) => {
  if (!isValidObjectId(ownerId)) throw createError("Invalid authenticated user ID", 401);
  return new Types.ObjectId(ownerId);
};

export const createMedicalReport = async (ownerId: string, payload: CreateMedicalReportInput) => {
  const hospitalId = await getHospitalId(ownerId);
  await validatePatient(payload.patientId, hospitalId);

  const report = await MedicalReport.create({
    hospitalId,
    patientId: new Types.ObjectId(payload.patientId),
    reportNumber: generateReportNumber(),
    title: payload.title.trim(),
    category: payload.category,
    reportType: payload.reportType?.trim(),
    sourceModule: payload.sourceModule || "MANUAL",
    sourceRecordId: payload.sourceRecordId && isValidObjectId(payload.sourceRecordId)
      ? new Types.ObjectId(payload.sourceRecordId) : undefined,
    reportDate: payload.reportDate ? new Date(payload.reportDate) : new Date(),
    status: "PENDING",
    findings: payload.findings?.trim(),
    impression: payload.impression?.trim(),
    recommendations: payload.recommendations?.trim(),
    clinicalNotes: payload.clinicalNotes?.trim(),
    attachments: payload.attachments || [],
    tags: payload.tags || [],
    createdBy: safeUserId(ownerId),
  });

  return MedicalReport.findOne({ _id: report._id, hospitalId })
    .populate({ path: "patientId", select: "_id uhid firstName lastName phone gender" })
    .lean();
};

export const getMedicalReports = async (
  ownerId: string,
  filters: {
    page: number; limit: number; search?: string; patientId?: string;
    category?: string; status?: string; fromDate?: string; toDate?: string;
  }
) => {
  const hospitalId = await getHospitalId(ownerId);
  const page = Math.max(1, filters.page || 1);
  const limit = Math.min(100, Math.max(1, filters.limit || 10));
  const query: Record<string, any> = { hospitalId, isDeleted: false };

  if (filters.patientId) {
    if (!isValidObjectId(filters.patientId)) throw createError("Invalid patient ID");
    query.patientId = new Types.ObjectId(filters.patientId);
  }
  if (filters.category) query.category = filters.category;
  if (filters.status) query.status = filters.status;

  if (filters.fromDate || filters.toDate) {
    query.reportDate = {};
    if (filters.fromDate) {
      const from = new Date(filters.fromDate);
      if (Number.isNaN(from.getTime())) throw createError("Invalid fromDate");
      query.reportDate.$gte = from;
    }
    if (filters.toDate) {
      const to = new Date(filters.toDate);
      if (Number.isNaN(to.getTime())) throw createError("Invalid toDate");
      to.setHours(23, 59, 59, 999);
      query.reportDate.$lte = to;
    }
  }

  if (filters.search?.trim()) {
    const regex = new RegExp(filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.$or = [
      { reportNumber: regex }, { title: regex }, { reportType: regex },
      { findings: regex }, { impression: regex },
    ];
  }

  const [reports, total] = await Promise.all([
    MedicalReport.find(query)
      .populate({ path: "patientId", select: "_id uhid firstName lastName phone gender" })
      .populate({ path: "createdBy", select: "_id name username" })
      .populate({ path: "verifiedBy", select: "_id name username" })
      .sort({ reportDate: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    MedicalReport.countDocuments(query),
  ]);

  return {
    reports,
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
  };
};

export const getMedicalReportById = async (ownerId: string, reportId: string) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidObjectId(reportId)) throw createError("Invalid medical report ID");

  const report = await MedicalReport.findOne({
    _id: new Types.ObjectId(reportId), hospitalId, isDeleted: false,
  })
    .populate({ path: "patientId", select: "_id uhid firstName lastName phone gender" })
    .populate({ path: "createdBy", select: "_id name username" })
    .populate({ path: "verifiedBy", select: "_id name username" })
    .lean();

  if (!report) throw createError("Medical report not found", 404);
  return report;
};

export const updateMedicalReport = async (
  ownerId: string,
  reportId: string,
  payload: Partial<CreateMedicalReportInput>
) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidObjectId(reportId)) throw createError("Invalid medical report ID");

  const report = await MedicalReport.findOne({
    _id: new Types.ObjectId(reportId), hospitalId, isDeleted: false,
    status: { $in: ["DRAFT", "PENDING", "REJECTED"] },
  });
  if (!report) throw createError("Medical report not found or cannot be edited in current status", 404);

  if (payload.patientId) {
    await validatePatient(payload.patientId, hospitalId);
    report.patientId = new Types.ObjectId(payload.patientId);
  }

  if (payload.title !== undefined) report.title = payload.title.trim();
  if (payload.category !== undefined) report.category = payload.category as any;
  if (payload.reportType !== undefined) report.reportType = payload.reportType?.trim();
  if (payload.sourceModule !== undefined) report.sourceModule = payload.sourceModule as any;
  if (payload.sourceRecordId !== undefined) {
    if (payload.sourceRecordId && !isValidObjectId(payload.sourceRecordId)) throw createError("Invalid sourceRecordId");
    report.sourceRecordId = payload.sourceRecordId ? new Types.ObjectId(payload.sourceRecordId) : undefined;
  }
  if (payload.reportDate !== undefined) report.reportDate = new Date(payload.reportDate);
  if (payload.findings !== undefined) report.findings = payload.findings;
  if (payload.impression !== undefined) report.impression = payload.impression;
  if (payload.recommendations !== undefined) report.recommendations = payload.recommendations;
  if (payload.clinicalNotes !== undefined) report.clinicalNotes = payload.clinicalNotes;
  if (payload.attachments !== undefined) report.attachments = payload.attachments as any;
  if (payload.tags !== undefined) report.tags = payload.tags;

  report.status = "PENDING";
  report.verifiedBy = undefined;
  report.verifiedAt = undefined;
  report.rejectionReason = undefined;
  await report.save();

  return MedicalReport.findOne({ _id: report._id, hospitalId })
    .populate({ path: "patientId", select: "_id uhid firstName lastName phone gender" })
    .lean();
};

export const updateMedicalReportStatus = async (
  ownerId: string,
  reportId: string,
  status: MedicalReportStatus,
  rejectionReason?: string
) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidObjectId(reportId)) throw createError("Invalid medical report ID");
  const update: Record<string, any> = { status };

  if (status === "VERIFIED") {
    update.verifiedBy = safeUserId(ownerId);
    update.verifiedAt = new Date();
    update.rejectionReason = undefined;
  } else if (status === "REJECTED") {
    update.rejectionReason = rejectionReason?.trim() || "Rejected by reviewer";
    update.verifiedBy = undefined;
    update.verifiedAt = undefined;
  } else {
    update.verifiedBy = undefined;
    update.verifiedAt = undefined;
    update.rejectionReason = undefined;
  }

  const report = await MedicalReport.findOneAndUpdate(
    { _id: new Types.ObjectId(reportId), hospitalId, isDeleted: false },
    { $set: update },
    { new: true, runValidators: true }
  ).populate({ path: "patientId", select: "_id uhid firstName lastName phone gender" });

  if (!report) throw createError("Medical report not found", 404);
  return report;
};

export const deleteMedicalReport = async (ownerId: string, reportId: string) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidObjectId(reportId)) throw createError("Invalid medical report ID");

  const report = await MedicalReport.findOneAndUpdate(
    {
      _id: new Types.ObjectId(reportId), hospitalId,
      isDeleted: false, status: { $ne: "VERIFIED" },
    },
    { $set: { isDeleted: true } },
    { new: true }
  );
  if (!report) throw createError("Report not found or verified reports cannot be deleted", 404);
  return report;
};

export const getMedicalReportSummary = async (ownerId: string) => {
  const hospitalId = await getHospitalId(ownerId);
  const match = { hospitalId, isDeleted: false };

  const [statusCounts, categoryCounts, recentReports] = await Promise.all([
    MedicalReport.aggregate([{ $match: match }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    MedicalReport.aggregate([{ $match: match }, { $group: { _id: "$category", count: { $sum: 1 } } }]),
    MedicalReport.find(match).sort({ createdAt: -1 }).limit(5)
      .populate({ path: "patientId", select: "_id uhid firstName lastName" }).lean(),
  ]);

  const byStatus = Object.fromEntries(statusCounts.map((x) => [x._id, x.count]));
  const byCategory = Object.fromEntries(categoryCounts.map((x) => [x._id, x.count]));
  return {
    total: Object.values(byStatus).reduce((sum: number, value: any) => sum + Number(value), 0),
    pending: byStatus.PENDING || 0,
    draft: byStatus.DRAFT || 0,
    verified: byStatus.VERIFIED || 0,
    rejected: byStatus.REJECTED || 0,
    archived: byStatus.ARCHIVED || 0,
    byStatus, byCategory, recentReports,
  };
};
