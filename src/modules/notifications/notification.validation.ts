import mongoose from "mongoose";

const OBJECT_ID = /^[a-f\d]{24}$/i;

const TYPES = [
  "GENERAL",
  "STAFF",
  "PAYROLL",
  "PHARMACY",
  "BILLING",
  "APPOINTMENT",
  "OPD_REGISTRATION",
  "INVENTORY",
  "SYSTEM",
  "PERMISSION_UPDATE",
  "PATIENT_QUEUE",
  "OPD_CONSULTATION",
  "IPD_MANAGEMENT",
  "EMERGENCY",
  "ICU",
  "INSURANCE_TPA",
  "BILLING",
  "MEDICINES",
  "PURCHASES",
  "STOCK",
  "SUPPLIERS",
  "REFUNDS",
  "STAFF_ATTENDANCE",
  "DUTY_ROSTER",
  "PAYROLL",
  "EMERGENCY",
  "BLOOD_BANK",
  "APPOINTMENTS",
  "OPD_REGISTRATION",
  "PATIENT_QUEUE",
  "OPD_CONSULTATION",
  "IPD_MANAGEMENT",
  "OPERATION_THEATRE",
  "NURSING_STATION",
  "PRESCRIPTION",
  "LABORATORY",
  "RADIOLOGY",
  "EXPIRY_ALERTS",
  "PAYMENTS",
];

const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"];

const AUDIENCES = ["USER", "STAFF", "DEPARTMENT", "ALL_STAFF"];

const STATUSES = ["ACTIVE", "ARCHIVED"];

export interface CreateNotificationInput {
  title: string;
  message: string;
  type?: string;
  priority?: string;
  audience?: "USER" | "STAFF" | "DEPARTMENT" | "ALL_STAFF";
  recipientUserIds?: string[];
  recipientStaffId?: string;
  departmentId?: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
}

export function isObjectId(value: unknown): value is string {
  return (
    typeof value === "string" && OBJECT_ID.test(value) && mongoose.Types.ObjectId.isValid(value)
  );
}

/**
 * Validate create notification request.
 */
export function validateCreateNotification(body: any): string[] {
  const errors: string[] = [];

  if (typeof body?.title !== "string" || !body.title.trim()) {
    errors.push("title is required.");
  } else if (body.title.trim().length > 150) {
    errors.push("title cannot exceed 150 characters.");
  }

  if (typeof body?.message !== "string" || !body.message.trim()) {
    errors.push("message is required.");
  } else if (body.message.trim().length > 2000) {
    errors.push("message cannot exceed 2000 characters.");
  }

  if (body?.type !== undefined && !TYPES.includes(body.type)) {
    errors.push("Invalid notification type.");
  }

  if (body?.priority !== undefined && !PRIORITIES.includes(body.priority)) {
    errors.push("Invalid notification priority.");
  }

  if (body?.audience !== undefined && !AUDIENCES.includes(body.audience)) {
    errors.push("Invalid notification audience.");
  }

  if (body?.recipientUserIds !== undefined) {
    if (!Array.isArray(body.recipientUserIds) || body.recipientUserIds.length === 0) {
      errors.push("recipientUserIds must be a non-empty array.");
    } else if (body.recipientUserIds.some((id: unknown) => !isObjectId(id))) {
      errors.push("recipientUserIds contains an invalid user ID.");
    }
  }

  if (body?.recipientStaffId !== undefined && !isObjectId(body.recipientStaffId)) {
    errors.push("recipientStaffId must be a valid ID.");
  }

  if (body?.departmentId !== undefined && !isObjectId(body.departmentId)) {
    errors.push("departmentId must be a valid ID.");
  }

  if (
    body?.actionUrl !== undefined &&
    (typeof body.actionUrl !== "string" || body.actionUrl.length > 500)
  ) {
    errors.push("actionUrl must be a string of at most 500 characters.");
  }

  if (
    body?.metadata !== undefined &&
    (typeof body.metadata !== "object" || body.metadata === null || Array.isArray(body.metadata))
  ) {
    errors.push("metadata must be an object.");
  }

  const audience = body?.audience || "USER";

  if (audience === "USER" && !body?.recipientUserIds?.length) {
    errors.push("recipientUserIds is required when audience is USER.");
  }

  if (audience === "STAFF" && !body?.recipientStaffId) {
    errors.push("recipientStaffId is required when audience is STAFF.");
  }

  if (audience === "DEPARTMENT" && !body?.departmentId) {
    errors.push("departmentId is required when audience is DEPARTMENT.");
  }

  return errors;
}

/**
 * Validate notification list filters.
 */
export function validateListFilters(query: any): string[] {
  const errors: string[] = [];

  if (query?.isRead !== undefined && !["true", "false"].includes(String(query.isRead))) {
    errors.push("isRead must be true or false.");
  }

  if (query?.type && !TYPES.includes(String(query.type))) {
    errors.push("Invalid notification type.");
  }

  if (query?.priority && !PRIORITIES.includes(String(query.priority))) {
    errors.push("Invalid notification priority.");
  }

  if (query?.status && !STATUSES.includes(String(query.status))) {
    errors.push("status must be ACTIVE or ARCHIVED.");
  }

  if (
    query?.page !== undefined &&
    (!Number.isInteger(Number(query.page)) || Number(query.page) < 1)
  ) {
    errors.push("page must be a positive integer.");
  }

  if (
    query?.limit !== undefined &&
    (!Number.isInteger(Number(query.limit)) || Number(query.limit) < 1 || Number(query.limit) > 100)
  ) {
    errors.push("limit must be between 1 and 100.");
  }

  return errors;
}

/**
 * Validate notification ID.
 */
export function validateNotificationId(id: string): boolean {
  return isObjectId(id);
}
