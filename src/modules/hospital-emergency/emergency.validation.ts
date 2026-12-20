import mongoose from "mongoose";

// =====================================================
// TYPES
// =====================================================

export type TriageLevel = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

export interface EmergencyInput {
  patientId: string;
  doctorId?: string;
  triageLevel?: TriageLevel;
  chiefComplaint: string;
  arrivalMode?: string;
  arrivalDate?: string;
  notes?: string;
}

export interface EmergencyUpdateInput {
  patientId?: string;
  doctorId?: string | null;
  triageLevel?: TriageLevel;
  chiefComplaint?: string;
  arrivalMode?: string;
  arrivalDate?: string;
  notes?: string;
}

// =====================================================
// CONSTANTS
// =====================================================

const triageLevels: TriageLevel[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

const isValidId = (value: unknown): value is string =>
  typeof value === "string" &&
  mongoose.Types.ObjectId.isValid(value) &&
  new mongoose.Types.ObjectId(value).toString() === value.toLowerCase();

// =====================================================
// COMMON VALIDATION
// =====================================================

function validateObject(data: unknown) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return {
      valid: false,
      errors: ["Request body must be a JSON object."],
      body: {} as Record<string, unknown>,
    };
  }

  return {
    valid: true,
    errors: [] as string[],
    body: data as Record<string, unknown>,
  };
}

function validateDate(value: unknown, errors: string[]) {
  if (typeof value !== "string" || !value.trim()) {
    errors.push("arrivalDate must be a valid date.");
    return;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    errors.push("arrivalDate must be a valid date.");
  }
}

// =====================================================
// CREATE EMERGENCY VALIDATION
// =====================================================

export function validateCreateEmergency(data: unknown) {
  const result = validateObject(data);
  const errors = result.errors;
  const body = result.body;

  const allowedFields = [
    "patientId",
    "doctorId",
    "triageLevel",
    "chiefComplaint",
    "arrivalMode",
    "arrivalDate",
    "notes",
  ];

  // Unknown field validation
  for (const key of Object.keys(body)) {
    if (!allowedFields.includes(key)) {
      errors.push(`Unknown field: ${key}`);
    }
  }

  // Patient ID
  if (!isValidId(body.patientId)) {
    errors.push("patientId must be a valid MongoDB ObjectId.");
  }

  // Doctor ID (Optional)
  if (
    body.doctorId !== undefined &&
    body.doctorId !== null &&
    body.doctorId !== "" &&
    !isValidId(body.doctorId)
  ) {
    errors.push("doctorId must be a valid MongoDB ObjectId.");
  }

  // Chief Complaint
  if (typeof body.chiefComplaint !== "string" || !body.chiefComplaint.trim()) {
    errors.push("chiefComplaint is required.");
  }

  // Triage
  if (body.triageLevel !== undefined && !triageLevels.includes(body.triageLevel as TriageLevel)) {
    errors.push(`triageLevel must be one of: ${triageLevels.join(", ")}.`);
  }

  // Arrival Mode and Notes
  for (const key of ["arrivalMode", "notes"]) {
    if (body[key] !== undefined && typeof body[key] !== "string") {
      errors.push(`${key} must be a string.`);
    }
  }

  // Arrival Date
  if (body.arrivalDate !== undefined) {
    validateDate(body.arrivalDate, errors);
  }

  return {
    valid: errors.length === 0,
    errors,

    value: {
      patientId: typeof body.patientId === "string" ? body.patientId : "",

      doctorId:
        typeof body.doctorId === "string" && body.doctorId.trim()
          ? body.doctorId.trim()
          : undefined,

      triageLevel: (body.triageLevel as TriageLevel) || "MEDIUM",

      chiefComplaint: typeof body.chiefComplaint === "string" ? body.chiefComplaint.trim() : "",

      arrivalMode: typeof body.arrivalMode === "string" ? body.arrivalMode.trim() : undefined,

      arrivalDate: typeof body.arrivalDate === "string" ? body.arrivalDate : undefined,

      notes: typeof body.notes === "string" ? body.notes.trim() : undefined,
    } as EmergencyInput,
  };
}

// =====================================================
// UPDATE EMERGENCY VALIDATION
// =====================================================

export function validateUpdateEmergency(data: unknown) {
  const result = validateObject(data);
  const errors = result.errors;
  const body = result.body;

  const allowedFields = [
    "patientId",
    "doctorId",
    "triageLevel",
    "chiefComplaint",
    "arrivalMode",
    "arrivalDate",
    "notes",
  ];

  // Unknown fields
  for (const key of Object.keys(body)) {
    if (!allowedFields.includes(key)) {
      errors.push(`Unknown field: ${key}`);
    }
  }

  // At least one field required
  if (Object.keys(body).length === 0) {
    errors.push("At least one field is required for update.");
  }

  // Patient ID
  if (body.patientId !== undefined && !isValidId(body.patientId)) {
    errors.push("patientId must be a valid MongoDB ObjectId.");
  }

  // Doctor ID
  // null or empty string means remove doctor assignment.
  if (
    body.doctorId !== undefined &&
    body.doctorId !== null &&
    body.doctorId !== "" &&
    !isValidId(body.doctorId)
  ) {
    errors.push("doctorId must be a valid MongoDB ObjectId.");
  }

  // Triage
  if (body.triageLevel !== undefined && !triageLevels.includes(body.triageLevel as TriageLevel)) {
    errors.push(`triageLevel must be one of: ${triageLevels.join(", ")}.`);
  }

  // Chief Complaint
  if (
    body.chiefComplaint !== undefined &&
    (typeof body.chiefComplaint !== "string" || !body.chiefComplaint.trim())
  ) {
    errors.push("chiefComplaint cannot be empty.");
  }

  // Arrival Mode and Notes
  for (const key of ["arrivalMode", "notes"]) {
    if (body[key] !== undefined && typeof body[key] !== "string") {
      errors.push(`${key} must be a string.`);
    }
  }

  // Arrival Date
  if (body.arrivalDate !== undefined) {
    validateDate(body.arrivalDate, errors);
  }

  return {
    valid: errors.length === 0,
    errors,

    value: {
      ...(body.patientId !== undefined && {
        patientId: body.patientId as string,
      }),

      ...(body.doctorId !== undefined && {
        doctorId: body.doctorId === null || body.doctorId === "" ? null : (body.doctorId as string),
      }),

      ...(body.triageLevel !== undefined && {
        triageLevel: body.triageLevel as TriageLevel,
      }),

      ...(body.chiefComplaint !== undefined && {
        chiefComplaint: (body.chiefComplaint as string).trim(),
      }),

      ...(body.arrivalMode !== undefined && {
        arrivalMode: (body.arrivalMode as string).trim(),
      }),

      ...(body.arrivalDate !== undefined && {
        arrivalDate: body.arrivalDate as string,
      }),

      ...(body.notes !== undefined && {
        notes: (body.notes as string).trim(),
      }),
    } as EmergencyUpdateInput,
  };
}

// =====================================================
// TRIAGE VALIDATION
// =====================================================

export function validateTriage(data: unknown) {
  const result = validateObject(data);
  const body = result.body;
  const errors = result.errors;

  if (!triageLevels.includes(body.triageLevel as TriageLevel)) {
    errors.push(`triageLevel must be one of: ${triageLevels.join(", ")}.`);
  }

  for (const key of Object.keys(body)) {
    if (key !== "triageLevel") {
      errors.push(`Unknown field: ${key}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,

    value: {
      triageLevel: body.triageLevel as TriageLevel,
    },
  };
}

// =====================================================
// DOCTOR ASSIGNMENT VALIDATION
// =====================================================

export function validateDoctorAssignment(data: unknown) {
  const result = validateObject(data);
  const body = result.body;
  const errors = result.errors;

  if (!isValidId(body.doctorId)) {
    errors.push("doctorId must be a valid MongoDB ObjectId.");
  }

  for (const key of Object.keys(body)) {
    if (key !== "doctorId") {
      errors.push(`Unknown field: ${key}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,

    value: {
      doctorId: body.doctorId as string,
    },
  };
}

// =====================================================
// VITALS VALIDATION
// =====================================================

export function validateVitals(data: unknown) {
  const result = validateObject(data);
  const body = result.body;
  const errors = result.errors;

  const allowed = ["bloodPressure", "pulse", "temperature", "respiratoryRate", "spo2", "weight"];

  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) {
      errors.push(`Unknown field: ${key}`);
    }
  }

  if (Object.keys(body).length === 0) {
    errors.push("At least one vital value is required.");
  }

  if (
    body.bloodPressure !== undefined &&
    (typeof body.bloodPressure !== "string" || !body.bloodPressure.trim())
  ) {
    errors.push("bloodPressure must be a non-empty string.");
  }

  const value: Record<string, unknown> = {};

  if (typeof body.bloodPressure === "string") {
    value.bloodPressure = body.bloodPressure.trim();
  }

  for (const key of ["pulse", "temperature", "respiratoryRate", "spo2", "weight"]) {
    if (body[key] !== undefined) {
      const numberValue = Number(body[key]);

      if (!Number.isFinite(numberValue) || numberValue < 0) {
        errors.push(`${key} must be a number greater than or equal to 0.`);
      } else if (key === "spo2" && numberValue > 100) {
        errors.push("spo2 cannot be greater than 100.");
      } else {
        value[key] = numberValue;
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    value,
  };
}

// =====================================================
// TREATMENT VALIDATION
// =====================================================

export function validateTreatment(data: unknown) {
  const result = validateObject(data);
  const body = result.body;
  const errors = result.errors;

  for (const key of Object.keys(body)) {
    if (!["treatment", "notes"].includes(key)) {
      errors.push(`Unknown field: ${key}`);
    }
  }

  if (typeof body.treatment !== "string" || !body.treatment.trim()) {
    errors.push("treatment is required.");
  }

  if (body.notes !== undefined && typeof body.notes !== "string") {
    errors.push("notes must be a string.");
  }

  return {
    valid: errors.length === 0,
    errors,

    value: {
      treatment: typeof body.treatment === "string" ? body.treatment.trim() : "",

      notes: typeof body.notes === "string" ? body.notes.trim() : undefined,
    },
  };
}

// =====================================================
// BED ALLOCATION VALIDATION
// =====================================================

export function validateBedAllocation(data: unknown) {
  const result = validateObject(data);
  const body = result.body;
  const errors = result.errors;

  if (!isValidId(body.wardId)) {
    errors.push("wardId must be a valid MongoDB ObjectId.");
  }

  if (!isValidId(body.bedId)) {
    errors.push("bedId must be a valid MongoDB ObjectId.");
  }

  for (const key of Object.keys(body)) {
    if (!["wardId", "bedId"].includes(key)) {
      errors.push(`Unknown field: ${key}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,

    value: {
      wardId: body.wardId as string,
      bedId: body.bedId as string,
    },
  };
}

// =====================================================
// DISCHARGE VALIDATION
// =====================================================

export function validateDischarge(data: unknown) {
  const result = validateObject(data);
  const body = result.body;
  const errors = result.errors;

  for (const key of Object.keys(body)) {
    if (key !== "dischargeSummary") {
      errors.push(`Unknown field: ${key}`);
    }
  }

  if (body.dischargeSummary !== undefined && typeof body.dischargeSummary !== "string") {
    errors.push("dischargeSummary must be a string.");
  }

  return {
    valid: errors.length === 0,
    errors,

    value: {
      dischargeSummary:
        typeof body.dischargeSummary === "string" ? body.dischargeSummary.trim() : "",
    },
  };
}
