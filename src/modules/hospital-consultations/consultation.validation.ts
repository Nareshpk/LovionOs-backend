import { Types } from "mongoose";
import { CONSULTATION_STATUSES, ConsultationStatus } from "./consultation.model";

export interface ConsultationPayload {
  appointmentId: string;
  patientId: string;
  doctorId: string;
  departmentId?: string;
  consultationDate?: string;
  vitals?: {
    bloodPressureSystolic?: number;
    bloodPressureDiastolic?: number;
    pulse?: number;
    temperature?: number;
    temperatureUnit?: "C" | "F";
    spo2?: number;
    respiratoryRate?: number;
    height?: number;
    weight?: number;
    bmi?: number;
  };
  chiefComplaint: string;
  symptoms?: string[];
  clinicalExamination?: string;
  diagnosis?: string[];
  doctorNotes?: string;
  treatmentPlan?: string;
  followUpDate?: string | null;
  status?: ConsultationStatus;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const optionalNumber = (value: unknown, field: string, min: number, max: number) => {
  if (value === undefined || value === null || value === "") return;
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue) || numberValue < min || numberValue > max) {
    throw Object.assign(new Error(`${field} must be a number between ${min} and ${max}`), {
      statusCode: 400,
    });
  }
};

const validateId = (value: unknown, field: string, required = true) => {
  if (!value && !required) return;
  if (typeof value !== "string" || !Types.ObjectId.isValid(value)) {
    throw Object.assign(new Error(`${field} must be a valid ID`), { statusCode: 400 });
  }
};

export const validateCreateConsultation = (body: unknown): ConsultationPayload => {
  if (!isObject(body)) {
    throw Object.assign(new Error("Request body must be an object"), { statusCode: 400 });
  }

  validateId(body.appointmentId, "appointmentId");
  validateId(body.patientId, "patientId");
  validateId(body.doctorId, "doctorId");
  validateId(body.departmentId, "departmentId", false);

  const chiefComplaint = String(body.chiefComplaint ?? "").trim();
  if (!chiefComplaint) {
    throw Object.assign(new Error("Chief complaint is required"), { statusCode: 400 });
  }
  if (chiefComplaint.length > 2000) {
    throw Object.assign(new Error("Chief complaint cannot exceed 2000 characters"), { statusCode: 400 });
  }

  const vitals = body.vitals;
  if (vitals !== undefined && !isObject(vitals)) {
    throw Object.assign(new Error("vitals must be an object"), { statusCode: 400 });
  }
  if (isObject(vitals)) {
    optionalNumber(vitals.bloodPressureSystolic, "Systolic BP", 0, 300);
    optionalNumber(vitals.bloodPressureDiastolic, "Diastolic BP", 0, 200);
    optionalNumber(vitals.pulse, "Pulse", 0, 300);
    optionalNumber(vitals.temperature, "Temperature", 0, 50);
    optionalNumber(vitals.spo2, "SpO2", 0, 100);
    optionalNumber(vitals.respiratoryRate, "Respiratory rate", 0, 100);
    optionalNumber(vitals.height, "Height", 0, 300);
    optionalNumber(vitals.weight, "Weight", 0, 500);
    optionalNumber(vitals.bmi, "BMI", 0, 150);
    if (vitals.temperatureUnit !== undefined && !["C", "F"].includes(String(vitals.temperatureUnit))) {
      throw Object.assign(new Error("temperatureUnit must be C or F"), { statusCode: 400 });
    }
  }

  const stringArray = (value: unknown, field: string): string[] | undefined => {
    if (value === undefined) return undefined;
    if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
      throw Object.assign(new Error(`${field} must be an array of strings`), { statusCode: 400 });
    }
    return value.map((item) => item.trim()).filter(Boolean);
  };

  const status = body.status === undefined ? "DRAFT" : String(body.status);
  if (!CONSULTATION_STATUSES.includes(status as ConsultationStatus)) {
    throw Object.assign(new Error("Invalid consultation status"), { statusCode: 400 });
  }

  const dateFields = ["consultationDate", "followUpDate"] as const;
  for (const field of dateFields) {
    const value = body[field];
    if (value !== undefined && value !== null && value !== "") {
      if (Number.isNaN(new Date(String(value)).getTime())) {
        throw Object.assign(new Error(`${field} must be a valid date`), { statusCode: 400 });
      }
    }
  }

  return {
    appointmentId: String(body.appointmentId),
    patientId: String(body.patientId),
    doctorId: String(body.doctorId),
    departmentId: body.departmentId ? String(body.departmentId) : undefined,
    consultationDate: body.consultationDate ? String(body.consultationDate) : undefined,
    vitals: isObject(vitals) ? (vitals as ConsultationPayload["vitals"]) : undefined,
    chiefComplaint,
    symptoms: stringArray(body.symptoms, "symptoms"),
    clinicalExamination: body.clinicalExamination ? String(body.clinicalExamination) : undefined,
    diagnosis: stringArray(body.diagnosis, "diagnosis"),
    doctorNotes: body.doctorNotes ? String(body.doctorNotes) : undefined,
    treatmentPlan: body.treatmentPlan ? String(body.treatmentPlan) : undefined,
    followUpDate: body.followUpDate ? String(body.followUpDate) : null,
    status: status as ConsultationStatus,
  };
};

export const validateConsultationUpdate = (body: unknown) => {
  if (!isObject(body)) {
    throw Object.assign(new Error("Request body must be an object"), { statusCode: 400 });
  }

  const allowed = [
    "vitals",
    "chiefComplaint",
    "symptoms",
    "clinicalExamination",
    "diagnosis",
    "doctorNotes",
    "treatmentPlan",
    "followUpDate",
    "status",
  ];
  const updates: Record<string, unknown> = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(body, key)) updates[key] = body[key];
  }
  if (Object.keys(updates).length === 0) {
    throw Object.assign(new Error("No valid fields supplied for update"), { statusCode: 400 });
  }

  if (updates.chiefComplaint !== undefined) {
    const value = String(updates.chiefComplaint).trim();
    if (!value || value.length > 2000) {
      throw Object.assign(new Error("Chief complaint is required and must be under 2000 characters"), {
        statusCode: 400,
      });
    }
    updates.chiefComplaint = value;
  }
  if (updates.status !== undefined && !CONSULTATION_STATUSES.includes(updates.status as ConsultationStatus)) {
    throw Object.assign(new Error("Invalid consultation status"), { statusCode: 400 });
  }
  if (updates.followUpDate !== undefined && updates.followUpDate !== null && updates.followUpDate !== "") {
    if (Number.isNaN(new Date(String(updates.followUpDate)).getTime())) {
      throw Object.assign(new Error("followUpDate must be a valid date"), { statusCode: 400 });
    }
    updates.followUpDate = new Date(String(updates.followUpDate));
  } else if (updates.followUpDate === "") {
    updates.followUpDate = undefined;
  }
  return updates;
};
