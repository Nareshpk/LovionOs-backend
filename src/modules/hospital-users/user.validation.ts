import type { Request } from "express";

const roles = [
  "HOSPITAL_ADMIN",
  "DOCTOR",
  "NURSE",
  "RECEPTIONIST",
  "PHARMACIST",
  "LAB_TECHNICIAN",
  "BILLING_STAFF",
  "HR_MANAGER",
  "ACCOUNTANT",
  "STAFF",
];
const statuses = ["ACTIVE", "INACTIVE", "LOCKED"];
const profileTypes = ["DOCTOR", "NURSE", "STAFF", "NONE"];

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function validateCreateHospitalUser(body: Request["body"]): string[] {
  const errors: string[] = [];
  if (!body || typeof body !== "object") return ["Request body is required"];

  for (const field of ["firstName", "lastName", "email", "password", "role"]) {
    if (typeof body[field] !== "string" || !body[field].trim()) {
      errors.push(`${field} is required`);
    }
  }

  if (body.email && !isEmail(body.email)) errors.push("Invalid email address");
  if (body.password && body.password.length < 8)
    errors.push("Password must be at least 8 characters");
  if (body.role && !roles.includes(body.role)) errors.push("Invalid user role");
  if (body.status && !statuses.includes(body.status)) errors.push("Invalid user status");
  if (body.linkedProfileType && !profileTypes.includes(body.linkedProfileType)) {
    errors.push("Invalid linkedProfileType");
  }
  if (body.linkedProfileType && body.linkedProfileType !== "NONE" && !body.linkedProfileId) {
    errors.push("linkedProfileId is required when a profile type is selected");
  }
  if (body.linkedProfileType === "NONE" && body.linkedProfileId) {
    errors.push("linkedProfileId must not be sent when linkedProfileType is NONE");
  }
  return errors;
}

export function validateUpdateHospitalUser(body: Request["body"]): string[] {
  const errors: string[] = [];
  if (!body || typeof body !== "object" || Object.keys(body).length === 0) {
    return ["At least one field is required for update"];
  }

  if (body.email && !isEmail(body.email)) errors.push("Invalid email address");
  if (
    body.password !== undefined &&
    (typeof body.password !== "string" || body.password.length < 8)
  ) {
    errors.push("Password must be at least 8 characters");
  }
  if (body.role && !roles.includes(body.role)) errors.push("Invalid user role");
  if (body.status && !statuses.includes(body.status)) errors.push("Invalid user status");
  if (body.linkedProfileType && !profileTypes.includes(body.linkedProfileType)) {
    errors.push("Invalid linkedProfileType");
  }
  if (body.linkedProfileType && body.linkedProfileType !== "NONE" && !body.linkedProfileId) {
    errors.push("linkedProfileId is required when a profile type is selected");
  }
  return errors;
}
