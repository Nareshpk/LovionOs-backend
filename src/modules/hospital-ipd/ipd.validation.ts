import { Types } from "mongoose";

import type { IPDAdmissionType, IPDDischargeType } from "./ipd.models";

// =====================================================
// TYPES
// =====================================================

export interface CreateIPDAdmissionInput {
  patientId: string;
  emergencyId?: string;
  emergencyRequestId?: string;
  doctorId?: string;
  admissionDate?: string;
  admissionType: IPDAdmissionType;
  admissionReason: string;
  diagnosis?: string[];
  notes?: string;
  wardId: string;
  roomId: string;
  bedId: string;
}

export interface TransferIPDBedInput {
  wardId: string;
  roomId: string;
  bedId: string;
  transferDate?: string;
  reason: string;
  notes?: string;
}

export interface DischargeIPDInput {
  dischargeDate?: string;
  dischargeType: IPDDischargeType;
  dischargeSummary: string;
}

export interface ValidationResult<T> {
  valid: boolean;
  value?: T;
  errors: string[];
}

// =====================================================
// COMMON HELPERS
// =====================================================

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidObjectId(value: unknown): value is string {
  return (
    typeof value === "string" && /^[a-fA-F0-9]{24}$/.test(value) && Types.ObjectId.isValid(value)
  );
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || value === null || typeof value === "string";
}

function cleanOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }

  return value.trim();
}

function isValidDate(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && !Number.isNaN(Date.parse(value));
}

function checkUnknownFields(
  body: Record<string, unknown>,
  allowedFields: string[],
  errors: string[],
): void {
  const unknownFields = Object.keys(body).filter((field) => !allowedFields.includes(field));

  if (unknownFields.length > 0) {
    errors.push(`Unknown fields: ${unknownFields.join(", ")}`);
  }
}

function validateRequiredObjectIds(
  body: Record<string, unknown>,
  fields: string[],
  errors: string[],
): void {
  for (const field of fields) {
    if (!isValidObjectId(body[field])) {
      errors.push(`${field} must be a valid MongoDB ObjectId`);
    }
  }
}

function validateOptionalObjectIds(
  body: Record<string, unknown>,
  fields: string[],
  errors: string[],
): void {
  for (const field of fields) {
    const value = body[field];

    if (value === undefined || value === null || value === "") {
      continue;
    }

    if (!isValidObjectId(value)) {
      errors.push(`${field} must be a valid MongoDB ObjectId`);
    }
  }
}

function validationFailure<T>(errors: string[]): ValidationResult<T> {
  return {
    valid: false,
    errors,
  };
}

// =====================================================
// CREATE IPD ADMISSION VALIDATION
// POST /api/hospital/ipd
// =====================================================

export function validateCreateIPDAdmission(
  body: unknown,
): ValidationResult<CreateIPDAdmissionInput> {
  const errors: string[] = [];

  if (!isObject(body)) {
    return validationFailure(["Request body must be a valid JSON object"]);
  }

  // ---------------------------------------------------
  // ALLOWED FIELDS
  // ---------------------------------------------------

  const allowedFields = [
    "patientId",
    "emergencyId",
    "emergencyRequestId",
    "doctorId",
    "admissionDate",
    "admissionType",
    "admissionReason",
    "diagnosis",
    "notes",
    "wardId",
    "roomId",
    "bedId",
  ];

  checkUnknownFields(body, allowedFields, errors);

  // ---------------------------------------------------
  // REQUIRED OBJECT IDS
  // ---------------------------------------------------

  validateRequiredObjectIds(body, ["patientId", "wardId", "roomId", "bedId"], errors);

  // ---------------------------------------------------
  // OPTIONAL OBJECT IDS
  // ---------------------------------------------------

  validateOptionalObjectIds(body, ["emergencyId", "emergencyRequestId", "doctorId"], errors);

  // ---------------------------------------------------
  // ADMISSION TYPE
  // ---------------------------------------------------

  const allowedAdmissionTypes: IPDAdmissionType[] = ["EMERGENCY", "PLANNED", "REFERRAL", "OPD"];

  if (
    typeof body.admissionType !== "string" ||
    !allowedAdmissionTypes.includes(body.admissionType as IPDAdmissionType)
  ) {
    errors.push(`admissionType must be one of: ${allowedAdmissionTypes.join(", ")}`);
  }

  // ---------------------------------------------------
  // ADMISSION REASON
  // ---------------------------------------------------

  if (typeof body.admissionReason !== "string" || !body.admissionReason.trim()) {
    errors.push("Admission reason is required");
  } else if (body.admissionReason.trim().length > 2000) {
    errors.push("Admission reason cannot exceed 2000 characters");
  }

  // ---------------------------------------------------
  // ADMISSION DATE
  // ---------------------------------------------------

  if (
    body.admissionDate !== undefined &&
    body.admissionDate !== null &&
    body.admissionDate !== ""
  ) {
    if (!isValidDate(body.admissionDate)) {
      errors.push("admissionDate must be a valid date");
    }
  }

  // ---------------------------------------------------
  // DIAGNOSIS
  // ---------------------------------------------------

  if (body.diagnosis !== undefined) {
    if (
      !Array.isArray(body.diagnosis) ||
      !body.diagnosis.every((item) => typeof item === "string" && item.trim().length > 0)
    ) {
      errors.push("diagnosis must be an array of non-empty strings");
    }
  }

  // ---------------------------------------------------
  // NOTES
  // ---------------------------------------------------

  if (!isOptionalString(body.notes)) {
    errors.push("notes must be a string");
  } else if (typeof body.notes === "string" && body.notes.length > 5000) {
    errors.push("Notes cannot exceed 5000 characters");
  }

  // ---------------------------------------------------
  // RETURN ERRORS
  // ---------------------------------------------------

  if (errors.length > 0) {
    return validationFailure(errors);
  }

  // ---------------------------------------------------
  // BUILD VALIDATED VALUE
  // ---------------------------------------------------

  const value: CreateIPDAdmissionInput = {
    patientId: body.patientId as string,
    wardId: body.wardId as string,
    roomId: body.roomId as string,
    bedId: body.bedId as string,

    admissionType: body.admissionType as IPDAdmissionType,

    admissionReason: (body.admissionReason as string).trim(),

    ...(cleanOptionalString(body.emergencyId) && {
      emergencyId: cleanOptionalString(body.emergencyId),
    }),

    ...(cleanOptionalString(body.emergencyRequestId) && {
      emergencyRequestId: cleanOptionalString(body.emergencyRequestId),
    }),

    ...(cleanOptionalString(body.doctorId) && {
      doctorId: cleanOptionalString(body.doctorId),
    }),

    ...(cleanOptionalString(body.admissionDate) && {
      admissionDate: cleanOptionalString(body.admissionDate),
    }),

    ...(Array.isArray(body.diagnosis) && {
      diagnosis: (body.diagnosis as string[]).map((item) => item.trim()),
    }),

    ...(cleanOptionalString(body.notes) && {
      notes: cleanOptionalString(body.notes),
    }),
  };

  return {
    valid: true,
    value,
    errors: [],
  };
}

// =====================================================
// TRANSFER IPD BED VALIDATION
// PATCH /api/hospital/ipd/:id/transfer-bed
// =====================================================

export function validateTransferIPDBed(body: unknown): ValidationResult<TransferIPDBedInput> {
  const errors: string[] = [];

  if (!isObject(body)) {
    return validationFailure(["Request body must be a valid JSON object"]);
  }

  // ---------------------------------------------------
  // ALLOWED FIELDS
  // ---------------------------------------------------

  const allowedFields = ["wardId", "roomId", "bedId", "transferDate", "reason", "notes"];

  checkUnknownFields(body, allowedFields, errors);

  // ---------------------------------------------------
  // REQUIRED OBJECT IDS
  // ---------------------------------------------------

  validateRequiredObjectIds(body, ["wardId", "roomId", "bedId"], errors);

  // ---------------------------------------------------
  // TRANSFER DATE
  // ---------------------------------------------------

  if (body.transferDate !== undefined && body.transferDate !== null && body.transferDate !== "") {
    if (!isValidDate(body.transferDate)) {
      errors.push("transferDate must be a valid date");
    }
  }

  // ---------------------------------------------------
  // TRANSFER REASON
  // ---------------------------------------------------

  if (typeof body.reason !== "string" || !body.reason.trim()) {
    errors.push("Transfer reason is required");
  } else if (body.reason.trim().length > 2000) {
    errors.push("Transfer reason cannot exceed 2000 characters");
  }

  // ---------------------------------------------------
  // NOTES
  // ---------------------------------------------------

  if (!isOptionalString(body.notes)) {
    errors.push("notes must be a string");
  } else if (typeof body.notes === "string" && body.notes.length > 5000) {
    errors.push("Notes cannot exceed 5000 characters");
  }

  if (errors.length > 0) {
    return validationFailure(errors);
  }

  // ---------------------------------------------------
  // BUILD VALUE
  // ---------------------------------------------------

  const value: TransferIPDBedInput = {
    wardId: body.wardId as string,
    roomId: body.roomId as string,
    bedId: body.bedId as string,
    reason: (body.reason as string).trim(),

    ...(cleanOptionalString(body.transferDate) && {
      transferDate: cleanOptionalString(body.transferDate),
    }),

    ...(cleanOptionalString(body.notes) && {
      notes: cleanOptionalString(body.notes),
    }),
  };

  return {
    valid: true,
    value,
    errors: [],
  };
}

// =====================================================
// DISCHARGE IPD VALIDATION
// POST /api/hospital/ipd/:id/discharge
// =====================================================

export function validateDischargeIPD(body: unknown): ValidationResult<DischargeIPDInput> {
  const errors: string[] = [];

  if (!isObject(body)) {
    return validationFailure(["Request body must be a valid JSON object"]);
  }

  // ---------------------------------------------------
  // ALLOWED FIELDS
  // ---------------------------------------------------

  const allowedFields = ["dischargeDate", "dischargeType", "dischargeSummary"];

  checkUnknownFields(body, allowedFields, errors);

  // ---------------------------------------------------
  // DISCHARGE TYPE
  // ---------------------------------------------------

  const allowedDischargeTypes: IPDDischargeType[] = [
    "NORMAL",
    "AGAINST_MEDICAL_ADVICE",
    "REFERRED",
    "ABSCONDED",
    "EXPIRED",
  ];

  if (
    typeof body.dischargeType !== "string" ||
    !allowedDischargeTypes.includes(body.dischargeType as IPDDischargeType)
  ) {
    errors.push(`dischargeType must be one of: ${allowedDischargeTypes.join(", ")}`);
  }

  // ---------------------------------------------------
  // DISCHARGE SUMMARY
  // ---------------------------------------------------

  if (typeof body.dischargeSummary !== "string" || !body.dischargeSummary.trim()) {
    errors.push("Discharge summary is required");
  } else if (body.dischargeSummary.trim().length > 5000) {
    errors.push("Discharge summary cannot exceed 5000 characters");
  }

  // ---------------------------------------------------
  // DISCHARGE DATE
  // ---------------------------------------------------

  if (
    body.dischargeDate !== undefined &&
    body.dischargeDate !== null &&
    body.dischargeDate !== ""
  ) {
    if (!isValidDate(body.dischargeDate)) {
      errors.push("dischargeDate must be a valid date");
    }
  }

  if (errors.length > 0) {
    return validationFailure(errors);
  }

  // ---------------------------------------------------
  // BUILD VALUE
  // ---------------------------------------------------

  const value: DischargeIPDInput = {
    dischargeType: body.dischargeType as IPDDischargeType,

    dischargeSummary: (body.dischargeSummary as string).trim(),

    ...(cleanOptionalString(body.dischargeDate) && {
      dischargeDate: cleanOptionalString(body.dischargeDate),
    }),
  };

  return {
    valid: true,
    value,
    errors: [],
  };
}
