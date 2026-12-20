import type { BloodGroup, PatientGender, PatientStatus } from "./patient.model";

export interface PatientInput {
  firstName: string; lastName: string; gender: PatientGender; phone: string;
  dateOfBirth?: string; bloodGroup?: BloodGroup; alternatePhone?: string; email?: string;
  address?: string; city?: string; state?: string; country?: string; pincode?: string;
  emergencyContact?: { name?: string; relationship?: string; phone?: string };
  allergies?: string[]; medicalConditions?: string[]; currentMedications?: string[];
  insurance?: { provider?: string; policyNumber?: string; validUntil?: string };
  status?: PatientStatus;
}

const genders: PatientGender[] = ["MALE", "FEMALE", "OTHER"];
const statuses: PatientStatus[] = ["ACTIVE", "INACTIVE", "DECEASED"];
const bloodGroups: BloodGroup[] = ["A_POSITIVE", "A_NEGATIVE", "B_POSITIVE", "B_NEGATIVE", "AB_POSITIVE", "AB_NEGATIVE", "O_POSITIVE", "O_NEGATIVE", "UNKNOWN"];
const allowed = ["firstName", "lastName", "gender", "dateOfBirth", "bloodGroup", "phone", "alternatePhone", "email", "address", "city", "state", "country", "pincode", "emergencyContact", "allergies", "medicalConditions", "currentMedications", "insurance", "status"];
const phoneRegex = /^\+?[0-9]{10,15}$/;

function isDate(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "" && !Number.isNaN(Date.parse(value));
}

function validate(data: unknown, partial: boolean): { valid: boolean; errors: string[]; value: Partial<PatientInput> } {
  const errors: string[] = [];
  const value: Record<string, unknown> = {};
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { valid: false, errors: ["Request body must be a JSON object."], value: {} };
  }
  const body = data as Record<string, unknown>;
  Object.keys(body).forEach((key) => { if (!allowed.includes(key)) errors.push(`Unknown field: ${key}`); });

  for (const key of ["firstName", "lastName", "gender", "phone"]) {
    if (!partial && (body[key] === undefined || body[key] === null || body[key] === "")) errors.push(`${key} is required.`);
    if (partial && body[key] !== undefined && (body[key] === null || (typeof body[key] === "string" && body[key].trim() === ""))) errors.push(`${key} cannot be empty.`);
  }

  const strings = ["firstName", "lastName", "phone", "alternatePhone", "email", "address", "city", "state", "country", "pincode"];
  for (const key of strings) {
    if (body[key] !== undefined) {
      if (typeof body[key] !== "string") errors.push(`${key} must be a string.`);
      else value[key] = body[key].trim();
    }
  }

  if (body.gender !== undefined) {
    if (!genders.includes(body.gender as PatientGender)) errors.push(`gender must be one of: ${genders.join(", ")}.`);
    else value.gender = body.gender;
  }
  if (body.status !== undefined) {
    if (!statuses.includes(body.status as PatientStatus)) errors.push(`status must be one of: ${statuses.join(", ")}.`);
    else value.status = body.status;
  }
  if (body.bloodGroup !== undefined) {
    if (!bloodGroups.includes(body.bloodGroup as BloodGroup)) errors.push("Invalid bloodGroup.");
    else value.bloodGroup = body.bloodGroup;
  }

  if (body.dateOfBirth !== undefined) {
    if (body.dateOfBirth === "") value.dateOfBirth = null;
    else if (!isDate(body.dateOfBirth)) errors.push("dateOfBirth must be a valid date.");
    else if (new Date(body.dateOfBirth).getTime() > Date.now()) errors.push("dateOfBirth cannot be in the future.");
    else value.dateOfBirth = new Date(body.dateOfBirth);
  }

  for (const key of ["phone", "alternatePhone"] as const) {
    const phone = body[key];
    if (phone !== undefined && phone !== "" && (typeof phone !== "string" || !phoneRegex.test(phone.trim()))) {
      errors.push(`${key} must contain 10 to 15 digits, optionally starting with +.`);
    }
  }
  if (body.email !== undefined && body.email !== "" &&
    (typeof body.email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()))) {
    errors.push("email must be a valid email address.");
  }

  for (const key of ["allergies", "medicalConditions", "currentMedications"] as const) {
    if (body[key] !== undefined) {
      if (!Array.isArray(body[key]) || !(body[key] as unknown[]).every((v) => typeof v === "string" && v.trim())) {
        errors.push(`${key} must be an array of non-empty strings.`);
      } else value[key] = (body[key] as string[]).map((v) => v.trim());
    }
  }

  if (body.emergencyContact !== undefined) {
    if (!body.emergencyContact || typeof body.emergencyContact !== "object" || Array.isArray(body.emergencyContact)) {
      errors.push("emergencyContact must be an object.");
    } else {
      const c = body.emergencyContact as Record<string, unknown>;
      const clean: Record<string, string> = {};
      for (const key of Object.keys(c)) if (!["name", "relationship", "phone"].includes(key)) errors.push(`Unknown emergencyContact field: ${key}`);
      for (const key of ["name", "relationship", "phone"]) {
        if (c[key] !== undefined) {
          if (typeof c[key] !== "string") errors.push(`emergencyContact.${key} must be a string.`);
          else clean[key] = (c[key] as string).trim();
        }
      }
      if (clean.phone && !phoneRegex.test(clean.phone)) errors.push("emergencyContact.phone must contain 10 to 15 digits.");
      value.emergencyContact = clean;
    }
  }

  if (body.insurance !== undefined) {
    if (!body.insurance || typeof body.insurance !== "object" || Array.isArray(body.insurance)) {
      errors.push("insurance must be an object.");
    } else {
      const insurance = body.insurance as Record<string, unknown>;
      const clean: Record<string, unknown> = {};
      for (const key of Object.keys(insurance)) if (!["provider", "policyNumber", "validUntil"].includes(key)) errors.push(`Unknown insurance field: ${key}`);
      for (const key of ["provider", "policyNumber"]) {
        if (insurance[key] !== undefined) {
          if (typeof insurance[key] !== "string") errors.push(`insurance.${key} must be a string.`);
          else clean[key] = (insurance[key] as string).trim();
        }
      }
      if (insurance.validUntil !== undefined) {
        if (insurance.validUntil === "") clean.validUntil = null;
        else if (!isDate(insurance.validUntil)) errors.push("insurance.validUntil must be a valid date.");
        else clean.validUntil = new Date(insurance.validUntil);
      }
      value.insurance = clean;
    }
  }

  if (!partial && body.status === undefined) value.status = "ACTIVE";
  if (!partial && body.bloodGroup === undefined) value.bloodGroup = "UNKNOWN";
  if (!partial && body.country === undefined) value.country = "India";
  return { valid: errors.length === 0, errors, value: value as Partial<PatientInput> };
}

export const validateCreatePatient = (data: unknown) => validate(data, false);
export const validateUpdatePatient = (data: unknown) => validate(data, true);
