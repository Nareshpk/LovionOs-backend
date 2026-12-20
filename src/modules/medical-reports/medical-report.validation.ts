import { Types } from "mongoose";

const CATEGORIES = [
  "LAB", "RADIOLOGY", "CARDIOLOGY", "DISCHARGE_SUMMARY",
  "PRESCRIPTION", "PROCEDURE", "OTHER",
] as const;

const STATUSES = ["DRAFT", "PENDING", "VERIFIED", "REJECTED", "ARCHIVED"] as const;
const SOURCES = ["MANUAL", "LABORATORY", "RADIOLOGY", "OTHER"] as const;

export interface CreateMedicalReportInput {
  patientId: string;
  title: string;
  category: (typeof CATEGORIES)[number];
  reportType?: string;
  sourceModule?: (typeof SOURCES)[number];
  sourceRecordId?: string;
  reportDate?: string;
  findings?: string;
  impression?: string;
  recommendations?: string;
  clinicalNotes?: string;
  attachments?: Array<{
    fileName: string;
    fileUrl: string;
    mimeType: string;
    fileSize?: number;
    storageKey?: string;
  }>;
  tags?: string[];
}

export const isValidObjectId = (value: unknown): value is string =>
  typeof value === "string" &&
  Types.ObjectId.isValid(value) &&
  new Types.ObjectId(value).toString() === value.toLowerCase();

export const validateCreateMedicalReport = (body: any): string[] => {
  const errors: string[] = [];
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return ["Request body must be a valid object"];
  }

  if (!isValidObjectId(body.patientId)) errors.push("Valid patientId is required");
  if (typeof body.title !== "string" || !body.title.trim()) errors.push("Report title is required");
  if (!CATEGORIES.includes(body.category)) errors.push(`category must be one of: ${CATEGORIES.join(", ")}`);
  if (body.sourceModule !== undefined && !SOURCES.includes(body.sourceModule)) {
    errors.push(`sourceModule must be one of: ${SOURCES.join(", ")}`);
  }
  if (body.reportDate !== undefined && (
    typeof body.reportDate !== "string" || Number.isNaN(new Date(body.reportDate).getTime())
  )) errors.push("Invalid reportDate");

  if (body.attachments !== undefined && !Array.isArray(body.attachments)) {
    errors.push("attachments must be an array");
  } else if (Array.isArray(body.attachments)) {
    body.attachments.forEach((file: any, index: number) => {
      if (!file || typeof file.fileName !== "string" ||
          typeof file.fileUrl !== "string" || typeof file.mimeType !== "string") {
        errors.push(`attachments[${index}] requires fileName, fileUrl and mimeType`);
      }
    });
  }
  if (body.tags !== undefined && (!Array.isArray(body.tags) || body.tags.some((tag: any) => typeof tag !== "string"))) {
    errors.push("tags must be an array of strings");
  }
  return errors;
};

export const validateUpdateMedicalReport = (body: any): string[] => {
  const errors: string[] = [];
  if (!body || typeof body !== "object" || Array.isArray(body)) return ["Request body must be a valid object"];
  if (body.patientId !== undefined && !isValidObjectId(body.patientId)) errors.push("Invalid patientId");
  if (body.category !== undefined && !CATEGORIES.includes(body.category)) errors.push("Invalid category");
  if (body.sourceModule !== undefined && !SOURCES.includes(body.sourceModule)) errors.push("Invalid sourceModule");
  if (body.status !== undefined && !STATUSES.includes(body.status)) errors.push("Invalid status");
  if (body.reportDate !== undefined && Number.isNaN(new Date(body.reportDate).getTime())) errors.push("Invalid reportDate");
  if (body.attachments !== undefined && !Array.isArray(body.attachments)) errors.push("attachments must be an array");
  return errors;
};
