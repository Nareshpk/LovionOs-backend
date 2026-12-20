import { Types } from "mongoose";

import {
  CreateIntakeOutputInput,
  CreateMedicationAdministrationInput,
  CreateNursingNoteInput,
  CreateNursingTaskInput,
  CreateObservationInput,
  CreateVitalInput,
  UpdateNursingTaskInput,
} from "./nursing.types";

import { RequestError } from "../hospital-emergency-ipd-request/emergency-ipd-request.service";

// =====================================================
// COMMON HELPERS
// =====================================================

const fail = (message: string): never => {
  throw new RequestError(message, 400);
};

export function requireObjectId(value: unknown, field: string): string {
  if (typeof value !== "string" || !Types.ObjectId.isValid(value)) {
    return fail(`${field} must be a valid ID.`);
  }

  return value;
}

function requiredString(value: unknown, field: string, max = 500): string {
  if (typeof value !== "string" || !value.trim()) {
    return fail(`${field} is required.`);
  }

  if (value.trim().length > max) {
    return fail(`${field} must be ${max} characters or fewer.`);
  }

  return value.trim();
}

function optionalString(value: unknown, field: string, max = 2000): string | undefined {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }

  if (typeof value !== "string" || value.trim().length > max) {
    return fail(`${field} must be a string of ${max} characters or fewer.`);
  }

  return value.trim();
}

function optionalNumber(
  value: unknown,
  field: string,
  min: number,
  max: number,
): number | undefined {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fail(`${field} must be between ${min} and ${max}.`);
  }

  return parsed;
}

function dateValue(value: unknown, field: string, optional = false): string | undefined {
  if ((value === undefined || value === null || value === "") && optional) {
    return undefined;
  }

  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    return fail(`${field} must be a valid date.`);
  }

  return value;
}

function base(body: Record<string, unknown>) {
  return {
    patientId: requireObjectId(body.patientId, "patientId"),

    admissionId: requireObjectId(body.admissionId, "admissionId"),
  };
}

// =====================================================
// VITAL SIGNS
// =====================================================

export function validateVital(body: Record<string, unknown>): CreateVitalInput {
  return {
    ...base(body),

    recordedAt: dateValue(body.recordedAt, "recordedAt", true),

    temperatureC: optionalNumber(body.temperatureC, "temperatureC", 25, 45),

    pulseBpm: optionalNumber(body.pulseBpm, "pulseBpm", 0, 300),

    respiratoryRate: optionalNumber(body.respiratoryRate, "respiratoryRate", 0, 100),

    systolicBP: optionalNumber(body.systolicBP, "systolicBP", 0, 350),

    diastolicBP: optionalNumber(body.diastolicBP, "diastolicBP", 0, 250),

    spo2: optionalNumber(body.spo2, "spo2", 0, 100),

    bloodGlucose: optionalNumber(body.bloodGlucose, "bloodGlucose", 0, 2000),

    weightKg: optionalNumber(body.weightKg, "weightKg", 0, 500),

    heightCm: optionalNumber(body.heightCm, "heightCm", 0, 300),

    painScore: optionalNumber(body.painScore, "painScore", 0, 10),

    notes: optionalString(body.notes, "notes"),
  };
}

// =====================================================
// NURSING NOTES
// =====================================================

export function validateNursingNote(body: Record<string, unknown>): CreateNursingNoteInput {
  const categories = ["GENERAL", "ASSESSMENT", "CARE_PLAN", "HANDOVER", "INCIDENT"];

  const category = body.category === undefined ? "GENERAL" : body.category;

  if (!categories.includes(String(category))) {
    return fail("Invalid nursing note category.");
  }

  return {
    ...base(body),

    note: requiredString(body.note, "note", 10000),

    category: category as CreateNursingNoteInput["category"],

    notedAt: dateValue(body.notedAt, "notedAt", true),
  };
}

// =====================================================
// MEDICATION ADMINISTRATION - SINGLE
// =====================================================

export function validateMedicationAdministration(
  body: Record<string, unknown>,
): CreateMedicationAdministrationInput {
  const statuses = ["GIVEN", "NOT_GIVEN", "REFUSED", "HELD"] as const;

  // Accept harmless casing/whitespace differences from the frontend.
  // The stored value is always normalized to the model enum format.
  const normalizedStatus = typeof body.status === "string" ? body.status.trim().toUpperCase() : "";

  if (!statuses.includes(normalizedStatus as (typeof statuses)[number])) {
    return fail(
      `Invalid medication administration status. Allowed values: ${statuses.join(", ")}.`,
    );
  }

  return {
    ...base(body),

    prescriptionId: requireObjectId(body.prescriptionId, "prescriptionId"),

    medicineId: requireObjectId(body.medicineId, "medicineId"),

    medicineName: requiredString(body.medicineName, "medicineName", 200),

    dose: requiredString(body.dose, "dose", 100),

    route: requiredString(body.route, "route", 100),

    scheduledAt: dateValue(body.scheduledAt, "scheduledAt")!,

    administeredAt: dateValue(body.administeredAt, "administeredAt", true),

    status: normalizedStatus as CreateMedicationAdministrationInput["status"],

    reason: optionalString(body.reason, "reason", 1000),

    notes: optionalString(body.notes, "notes"),
  };
}

// =====================================================
// MEDICATION ADMINISTRATION - BULK
// =====================================================

export type BulkMedicationAdministrationValidationInput = {
  patientId: string;
  admissionId: string;
  medicines: Omit<CreateMedicationAdministrationInput, "patientId" | "admissionId">[];
};

export function validateBulkMedicationAdministration(
  body: Record<string, unknown>,
): BulkMedicationAdministrationValidationInput {
  if (!body || typeof body !== "object") {
    return fail("Invalid request body.");
  }

  const patientId = requireObjectId(body.patientId, "patientId");

  const admissionId = requireObjectId(body.admissionId, "admissionId");

  if (!Array.isArray(body.medicines)) {
    return fail("medicines must be an array.");
  }

  if (body.medicines.length === 0) {
    return fail("At least one medicine is required.");
  }

  if (body.medicines.length > 100) {
    return fail("Maximum 100 medicines can be submitted at a time.");
  }

  const medicines = body.medicines.map((medicine: unknown, index: number) => {
    if (!medicine || typeof medicine !== "object" || Array.isArray(medicine)) {
      return fail(`Invalid medicine data at index ${index}.`);
    }

    try {
      return validateMedicationAdministration({
        ...(medicine as Record<string, unknown>),
        patientId,
        admissionId,
      });
    } catch (error: any) {
      throw new RequestError(
        `Medicine at index ${index}: ${error.message || "Invalid medicine data."}`,
        400,
      );
    }
  });

  return {
    patientId,
    admissionId,
    medicines: medicines.map(
      ({ patientId: _patientId, admissionId: _admissionId, ...medicine }) => medicine,
    ),
  };
}

// =====================================================
// INTAKE & OUTPUT
// =====================================================

export function validateIntakeOutput(body: Record<string, unknown>): CreateIntakeOutputInput {
  if (!["INTAKE", "OUTPUT"].includes(String(body.entryType))) {
    return fail("entryType must be INTAKE or OUTPUT.");
  }

  return {
    ...base(body),

    entryType: body.entryType as "INTAKE" | "OUTPUT",

    category: requiredString(body.category, "category", 100),

    amountMl: optionalNumber(body.amountMl, "amountMl", 0, 100000)!,

    recordedAt: dateValue(body.recordedAt, "recordedAt", true),

    notes: optionalString(body.notes, "notes"),
  };
}

// =====================================================
// NURSING TASKS - CREATE
// =====================================================

export function validateNursingTask(body: Record<string, unknown>): CreateNursingTaskInput {
  const priorities = ["LOW", "NORMAL", "HIGH", "URGENT"];

  const priority = body.priority === undefined ? "NORMAL" : body.priority;

  if (!priorities.includes(String(priority))) {
    return fail("Invalid task priority.");
  }

  return {
    ...base(body),

    title: requiredString(body.title, "title", 200),

    description: optionalString(body.description, "description", 3000),

    priority: priority as CreateNursingTaskInput["priority"],

    dueAt: dateValue(body.dueAt, "dueAt", true),

    assignedTo: body.assignedTo ? requireObjectId(body.assignedTo, "assignedTo") : undefined,
  };
}

// =====================================================
// NURSING TASKS - UPDATE
// =====================================================

export function validateTaskUpdate(body: Record<string, unknown>): UpdateNursingTaskInput {
  const result: UpdateNursingTaskInput = {};

  if (body.status !== undefined) {
    if (!["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"].includes(String(body.status))) {
      return fail("Invalid task status.");
    }

    result.status = body.status as UpdateNursingTaskInput["status"];
  }

  if (body.priority !== undefined) {
    if (!["LOW", "NORMAL", "HIGH", "URGENT"].includes(String(body.priority))) {
      return fail("Invalid task priority.");
    }

    result.priority = body.priority as UpdateNursingTaskInput["priority"];
  }

  if (body.description !== undefined) {
    result.description = optionalString(body.description, "description", 3000);
  }

  if (body.dueAt !== undefined) {
    result.dueAt = body.dueAt === null ? null : dateValue(body.dueAt, "dueAt");
  }

  if (body.assignedTo !== undefined) {
    result.assignedTo =
      body.assignedTo === null ? null : requireObjectId(body.assignedTo, "assignedTo");
  }

  if (body.completionNotes !== undefined) {
    result.completionNotes = optionalString(body.completionNotes, "completionNotes", 2000);
  }

  if (!Object.keys(result).length) {
    return fail("At least one field is required to update the task.");
  }

  return result;
}

// =====================================================
// PATIENT OBSERVATIONS
// =====================================================

export function validateObservation(body: Record<string, unknown>): CreateObservationInput {
  const severities = ["NORMAL", "WARNING", "CRITICAL"];

  const severity = body.severity === undefined ? "NORMAL" : body.severity;

  if (!severities.includes(String(severity))) {
    return fail("Invalid observation severity.");
  }

  return {
    ...base(body),

    title: requiredString(body.title, "title", 200),

    details: requiredString(body.details, "details", 5000),

    severity: severity as CreateObservationInput["severity"],

    observedAt: dateValue(body.observedAt, "observedAt", true),
  };
}
