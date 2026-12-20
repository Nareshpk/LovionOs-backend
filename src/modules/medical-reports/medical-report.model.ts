import mongoose, { Document, Model, Schema, Types } from "mongoose";

export const MEDICAL_REPORT_CATEGORIES = [
  "LAB", "RADIOLOGY", "CARDIOLOGY", "DISCHARGE_SUMMARY",
  "PRESCRIPTION", "PROCEDURE", "OTHER",
] as const;

export const MEDICAL_REPORT_STATUSES = [
  "DRAFT", "PENDING", "VERIFIED", "REJECTED", "ARCHIVED",
] as const;

export const MEDICAL_REPORT_SOURCE_MODULES = [
  "MANUAL", "LABORATORY", "RADIOLOGY", "OTHER",
] as const;

export type MedicalReportCategory = (typeof MEDICAL_REPORT_CATEGORIES)[number];
export type MedicalReportStatus = (typeof MEDICAL_REPORT_STATUSES)[number];
export type MedicalReportSourceModule = (typeof MEDICAL_REPORT_SOURCE_MODULES)[number];

export interface IMedicalReportAttachment {
  fileName: string;
  fileUrl: string;
  mimeType: string;
  fileSize?: number;
  storageKey?: string;
}

export interface IMedicalReport extends Document {
  hospitalId: Types.ObjectId;
  patientId: Types.ObjectId;
  reportNumber: string;
  title: string;
  category: MedicalReportCategory;
  reportType?: string;
  sourceModule: MedicalReportSourceModule;
  sourceRecordId?: Types.ObjectId;
  reportDate: Date;
  status: MedicalReportStatus;
  findings?: string;
  impression?: string;
  recommendations?: string;
  clinicalNotes?: string;
  attachments: IMedicalReportAttachment[];
  createdBy: Types.ObjectId;
  verifiedBy?: Types.ObjectId;
  verifiedAt?: Date;
  rejectionReason?: string;
  tags: string[];
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AttachmentSchema = new Schema<IMedicalReportAttachment>({
  fileName: { type: String, required: true, trim: true, maxlength: 255 },
  fileUrl: { type: String, required: true, trim: true },
  mimeType: { type: String, required: true, trim: true },
  fileSize: { type: Number, min: 0 },
  storageKey: { type: String, trim: true },
});

const MedicalReportSchema = new Schema<IMedicalReport>(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: "HospitalPatient", required: true, index: true },
    reportNumber: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    category: { type: String, enum: MEDICAL_REPORT_CATEGORIES, required: true, index: true },
    reportType: { type: String, trim: true, maxlength: 120 },
    sourceModule: { type: String, enum: MEDICAL_REPORT_SOURCE_MODULES, default: "MANUAL", required: true },
    sourceRecordId: { type: Schema.Types.ObjectId },
    reportDate: { type: Date, required: true, index: true },
    status: { type: String, enum: MEDICAL_REPORT_STATUSES, default: "PENDING", required: true, index: true },
    findings: { type: String, trim: true, maxlength: 20000 },
    impression: { type: String, trim: true, maxlength: 10000 },
    recommendations: { type: String, trim: true, maxlength: 10000 },
    clinicalNotes: { type: String, trim: true, maxlength: 10000 },
    attachments: { type: [AttachmentSchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    verifiedBy: { type: Schema.Types.ObjectId, ref: "User" },
    verifiedAt: Date,
    rejectionReason: { type: String, trim: true, maxlength: 2000 },
    tags: { type: [String], default: [] },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, versionKey: false }
);

MedicalReportSchema.index({ hospitalId: 1, reportNumber: 1 }, { unique: true });
MedicalReportSchema.index({ hospitalId: 1, patientId: 1, reportDate: -1 });
MedicalReportSchema.index({ hospitalId: 1, category: 1, status: 1 });

const MedicalReport: Model<IMedicalReport> =
  mongoose.models.MedicalReport ||
  mongoose.model<IMedicalReport>("MedicalReport", MedicalReportSchema);

export default MedicalReport;
