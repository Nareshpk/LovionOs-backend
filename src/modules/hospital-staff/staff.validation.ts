import type { Request } from "express";

const genders = ["MALE", "FEMALE", "OTHER"] as const;

const statuses = ["ACTIVE", "INACTIVE", "ON_LEAVE", "RESIGNED", "TERMINATED"] as const;

const employmentTypes = ["FULL_TIME", "PART_TIME", "CONTRACT", "TEMPORARY"] as const;

const shifts = ["MORNING", "EVENING", "NIGHT", "ROTATIONAL"] as const;

const loginRoles = [
  "PHARMACY",
  "LAB_TECHNICIAN",
  "RECEPTIONIST",
  "BILLING",
  "ACCOUNTANT",
  "STORE_MANAGER",
  "HR_MANAGER",
  "GENERAL_STAFF",
] as const;

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const requiredCreateFields = [
  "employeeCode",
  "firstName",
  "lastName",
  "gender",
  "phone",
  "designation",
] as const;

type ValidationBody = Record<string, unknown>;

function isObjectBody(body: unknown): body is ValidationBody {
  return body !== null && typeof body === "object" && !Array.isArray(body);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function validateCommonFields(body: ValidationBody): string[] {
  const errors: string[] = [];

  if (body.gender !== undefined && !genders.includes(body.gender as (typeof genders)[number])) {
    errors.push("gender must be MALE, FEMALE or OTHER");
  }

  if (body.status !== undefined && !statuses.includes(body.status as (typeof statuses)[number])) {
    errors.push("Invalid staff status");
  }

  if (
    body.employmentType !== undefined &&
    !employmentTypes.includes(body.employmentType as (typeof employmentTypes)[number])
  ) {
    errors.push("Invalid employmentType");
  }

  if (body.shift !== undefined && !shifts.includes(body.shift as (typeof shifts)[number])) {
    errors.push("Invalid shift");
  }

  if (body.email !== undefined && body.email !== "") {
    if (typeof body.email !== "string" || !emailRegex.test(body.email.trim())) {
      errors.push("Invalid email address");
    }
  }

  if (body.salary !== undefined) {
    if (typeof body.salary !== "number" || !Number.isFinite(body.salary) || body.salary < 0) {
      errors.push("salary must be a non-negative number");
    }
  }

  if (body.qualification !== undefined) {
    if (
      !Array.isArray(body.qualification) ||
      !body.qualification.every((value: unknown) => typeof value === "string")
    ) {
      errors.push("qualification must be an array of strings");
    }
  }

  if (body.departmentId !== undefined && body.departmentId !== "") {
    if (typeof body.departmentId !== "string" || !/^[a-fA-F0-9]{24}$/.test(body.departmentId)) {
      errors.push("Invalid departmentId");
    }
  }

  if (body.hasLoginAccess !== undefined) {
    if (typeof body.hasLoginAccess !== "boolean") {
      errors.push("hasLoginAccess must be a boolean");
    } else if (body.hasLoginAccess === true) {
      if (!isNonEmptyString(body.loginRole)) {
        errors.push("loginRole is required when login access is enabled");
      } else if (!loginRoles.includes(body.loginRole as (typeof loginRoles)[number])) {
        errors.push("Invalid loginRole");
      }
    }
  }

  if (
    body.loginRole !== undefined &&
    body.loginRole !== "" &&
    !loginRoles.includes(body.loginRole as (typeof loginRoles)[number])
  ) {
    errors.push("Invalid loginRole");
  }

  if (body.hasLoginAccess === false && body.loginRole !== undefined && body.loginRole !== "") {
    errors.push("loginRole must not be provided when login access is disabled");
  }

  for (const field of ["dateOfBirth", "joiningDate"] as const) {
    const value = body[field];

    if (value !== undefined && value !== null && value !== "") {
      if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
        errors.push(`${field} must be a valid date`);
      }
    }
  }

  if (
    body.phone !== undefined &&
    (!isNonEmptyString(body.phone) || !/^\+?[0-9]{10,15}$/.test(body.phone.trim()))
  ) {
    errors.push("Invalid phone number");
  }

  if (
    body.alternatePhone !== undefined &&
    body.alternatePhone !== "" &&
    (typeof body.alternatePhone !== "string" ||
      !/^\+?[0-9]{10,15}$/.test(body.alternatePhone.trim()))
  ) {
    errors.push("Invalid alternate phone number");
  }

  return errors;
}

/**
 * Validate staff creation request.
 */
export function validateCreateStaff(body: Request["body"]): string[] {
  const errors: string[] = [];

  if (!isObjectBody(body)) {
    return ["Request body is required"];
  }

  for (const field of requiredCreateFields) {
    if (!isNonEmptyString(body[field])) {
      errors.push(`${field} is required`);
    }
  }

  errors.push(...validateCommonFields(body));

  return errors;
}

/**
 * Validate staff update request.
 */
export function validateUpdateStaff(body: Request["body"]): string[] {
  if (!isObjectBody(body) || Object.keys(body).length === 0) {
    return ["At least one field is required for update"];
  }

  const errors: string[] = [];

  // Prevent changing system-generated fields.
  const restrictedFields = [
    "hospitalId",
    "employeeId",
    "_id",
    "createdAt",
    "updatedAt",
    "password",
    "username",
  ];

  for (const field of restrictedFields) {
    if (field in body) {
      errors.push(`${field} cannot be updated`);
    }
  }

  const stringFields = ["employeeCode", "firstName", "lastName", "phone", "designation"] as const;

  for (const field of stringFields) {
    if (field in body && !isNonEmptyString(body[field])) {
      errors.push(`${field} cannot be empty`);
    }
  }

  errors.push(...validateCommonFields(body));

  return errors;
}
