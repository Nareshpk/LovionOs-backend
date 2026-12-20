import type { DoctorGender, DoctorStatus } from "./doctor.model";

// ─────────────────────────────────────────────
// Doctor Input Interface
// ─────────────────────────────────────────────

export interface DoctorInput {
  departmentId: string;
  doctorCode: string;
  registrationNumber: string;

  firstName: string;
  lastName: string;

  gender: DoctorGender;
  dateOfBirth?: string | null;

  email: string;
  phone: string;
  alternatePhone?: string;

  qualification: string[];
  specialization: string;
  experienceYears: number;
  consultationFee: number;

  licenseNumber: string;
  joiningDate?: string | null;

  address?: string;
  city?: string;
  state?: string;
  pincode?: string;

  status?: DoctorStatus;
}

// ─────────────────────────────────────────────
// Validation Constants
// ─────────────────────────────────────────────

const genders: DoctorGender[] = ["MALE", "FEMALE", "OTHER"];

const statuses: DoctorStatus[] = ["ACTIVE", "INACTIVE", "ON_LEAVE"];

const allowedFields = [
  "departmentId",
  "doctorCode",
  "registrationNumber",
  "firstName",
  "lastName",
  "gender",
  "dateOfBirth",
  "email",
  "phone",
  "alternatePhone",
  "qualification",
  "specialization",
  "experienceYears",
  "consultationFee",
  "licenseNumber",
  "joiningDate",
  "address",
  "city",
  "state",
  "pincode",
  "status",
];

const requiredFields = [
  "departmentId",
  "doctorCode",
  "registrationNumber",
  "firstName",
  "lastName",
  "gender",
  "email",
  "phone",
  "qualification",
  "specialization",
  "experienceYears",
  "consultationFee",
  "licenseNumber",
];

const stringFields = [
  "departmentId",
  "doctorCode",
  "registrationNumber",
  "firstName",
  "lastName",
  "email",
  "phone",
  "alternatePhone",
  "specialization",
  "licenseNumber",
  "address",
  "city",
  "state",
  "pincode",
];

// ─────────────────────────────────────────────
// Helper Functions
// ─────────────────────────────────────────────

function validDate(value: unknown): boolean {
  if (typeof value !== "string" || value.trim() === "") {
    return false;
  }

  const date = new Date(value);

  return !Number.isNaN(date.getTime());
}

function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validPhone(value: string): boolean {
  return /^\+?[0-9]{10,15}$/.test(value);
}

function isValidObjectId(value: string): boolean {
  return /^[a-fA-F0-9]{24}$/.test(value);
}

// ─────────────────────────────────────────────
// Main Validation Function
// ─────────────────────────────────────────────

function validate(
  data: unknown,
  partial: boolean,
): {
  valid: boolean;
  errors: string[];
  value: Partial<DoctorInput>;
} {
  const errors: string[] = [];

  const value: Record<string, unknown> = {};

  // Validate request body
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return {
      valid: false,
      errors: ["Request body must be a JSON object."],
      value: {},
    };
  }

  const body = data as Record<string, unknown>;

  // ───────────────────────────────────────────
  // Check Unknown Fields
  // ───────────────────────────────────────────

  for (const key of Object.keys(body)) {
    if (!allowedFields.includes(key)) {
      errors.push(`Unknown field: ${key}`);
    }
  }

  // ───────────────────────────────────────────
  // Required Field Validation
  // ───────────────────────────────────────────

  for (const key of requiredFields) {
    if (!partial) {
      const fieldValue = body[key];

      if (
        fieldValue === undefined ||
        fieldValue === null ||
        (typeof fieldValue === "string" && fieldValue.trim() === "")
      ) {
        errors.push(`${key} is required.`);
      }
    } else if (body[key] !== undefined) {
      const fieldValue = body[key];

      if (fieldValue === null || (typeof fieldValue === "string" && fieldValue.trim() === "")) {
        errors.push(`${key} cannot be empty.`);
      }
    }
  }

  // ───────────────────────────────────────────
  // String Field Validation
  // ───────────────────────────────────────────

  for (const key of stringFields) {
    if (body[key] === undefined) {
      continue;
    }

    if (typeof body[key] !== "string") {
      errors.push(`${key} must be a string.`);
      continue;
    }

    value[key] = body[key].trim();
  }

  // ───────────────────────────────────────────
  // Department ID Validation
  // ───────────────────────────────────────────

  if (typeof body.departmentId === "string" && !isValidObjectId(body.departmentId.trim())) {
    errors.push("departmentId must be a valid MongoDB ID.");
  }

  // ───────────────────────────────────────────
  // Gender Validation
  // ───────────────────────────────────────────

  if (body.gender !== undefined) {
    if (typeof body.gender !== "string" || !genders.includes(body.gender as DoctorGender)) {
      errors.push(`gender must be one of: ${genders.join(", ")}.`);
    } else {
      value.gender = body.gender;
    }
  }

  // ───────────────────────────────────────────
  // Status Validation
  // ───────────────────────────────────────────

  if (body.status !== undefined) {
    if (typeof body.status !== "string" || !statuses.includes(body.status as DoctorStatus)) {
      errors.push(`status must be one of: ${statuses.join(", ")}.`);
    } else {
      value.status = body.status;
    }
  }

  // ───────────────────────────────────────────
  // Qualification Validation
  // ───────────────────────────────────────────

  if (body.qualification !== undefined) {
    if (
      !Array.isArray(body.qualification) ||
      body.qualification.length === 0 ||
      !body.qualification.every(
        (item: unknown) => typeof item === "string" && item.trim().length > 0,
      )
    ) {
      errors.push("qualification must be a non-empty array of strings.");
    } else {
      value.qualification = body.qualification.map((item: string) => item.trim());
    }
  }

  // ───────────────────────────────────────────
  // Number Validation
  // ───────────────────────────────────────────

  for (const key of ["experienceYears", "consultationFee"] as const) {
    if (body[key] === undefined) {
      continue;
    }

    if (
      body[key] === null ||
      body[key] === "" ||
      (typeof body[key] !== "number" && typeof body[key] !== "string")
    ) {
      errors.push(`${key} must be a valid number greater than or equal to 0.`);
      continue;
    }

    const number = Number(body[key]);

    if (!Number.isFinite(number) || number < 0) {
      errors.push(`${key} must be a number greater than or equal to 0.`);
    } else {
      value[key] = number;
    }
  }

  // ───────────────────────────────────────────
  // Date Validation
  // ───────────────────────────────────────────

  for (const key of ["dateOfBirth", "joiningDate"] as const) {
    if (body[key] === undefined) {
      continue;
    }

    // Allow clearing a date during update
    if (body[key] === null || body[key] === "") {
      if (partial) {
        value[key] = null;
      } else {
        errors.push(`${key} must be a valid date.`);
      }

      continue;
    }

    if (!validDate(body[key])) {
      errors.push(`${key} must be a valid date.`);
    } else {
      value[key] = new Date(body[key] as string).toISOString();
    }
  }

  // ───────────────────────────────────────────
  // Email Validation
  // ───────────────────────────────────────────

  if (body.email !== undefined) {
    if (typeof body.email !== "string" || !validEmail(body.email.trim())) {
      errors.push("email must be a valid email address.");
    } else {
      value.email = body.email.trim().toLowerCase();
    }
  }

  // ───────────────────────────────────────────
  // Phone Validation
  // ───────────────────────────────────────────

  for (const key of ["phone", "alternatePhone"] as const) {
    if (body[key] === undefined || body[key] === "") {
      continue;
    }

    if (typeof body[key] !== "string" || !validPhone(body[key].trim())) {
      errors.push(`${key} must contain 10 to 15 digits, optionally starting with +.`);
    } else {
      value[key] = body[key].trim();
    }
  }

  // ───────────────────────────────────────────
  // Default Values for Create
  // ───────────────────────────────────────────

  if (!partial) {
    if (body.status === undefined) {
      value.status = "ACTIVE";
    }

    if (body.experienceYears === undefined) {
      value.experienceYears = 0;
    }

    if (body.consultationFee === undefined) {
      value.consultationFee = 0;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    value: value as Partial<DoctorInput>,
  };
}

// ─────────────────────────────────────────────
// Public Validation Methods
// ─────────────────────────────────────────────

export function validateCreateDoctor(data: unknown) {
  return validate(data, false);
}

export function validateUpdateDoctor(data: unknown) {
  return validate(data, true);
}
