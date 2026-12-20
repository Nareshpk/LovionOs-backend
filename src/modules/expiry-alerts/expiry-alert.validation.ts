import { Types } from "mongoose";

const isValidDate = (value: unknown): boolean => {
  if (!value) return false;

  const date = new Date(value as string);

  return !Number.isNaN(date.getTime());
};

const isValidObjectId = (value: unknown): boolean => {
  return typeof value === "string" && Types.ObjectId.isValid(value);
};

export const validateCreateExpiryAlert = (body: any): string[] => {
  const errors: string[] = [];

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return ["Invalid request body"];
  }

  // Validate Inventory ID
  if (
    !body.inventoryId ||
    typeof body.inventoryId !== "string" ||
    !isValidObjectId(body.inventoryId)
  ) {
    errors.push("Valid inventoryId is required");
  }

  // Validate Notes
  if (body.notes !== undefined && body.notes !== null && typeof body.notes !== "string") {
    errors.push("Notes must be a string");
  }

  // Validate Reminder Date
  if (
    body.reminderDate !== undefined &&
    body.reminderDate !== null &&
    !isValidDate(body.reminderDate)
  ) {
    errors.push("Valid reminderDate is required");
  }

  return errors;
};

export const validateUpdateExpiryAlert = (body: any): string[] => {
  const errors: string[] = [];

  const allowedFields = ["status", "notes", "reminderDate"];

  const hasAllowedField = allowedFields.some((field) =>
    Object.prototype.hasOwnProperty.call(body, field),
  );

  if (!hasAllowedField) {
    errors.push("At least one field is required to update");
  }

  if (body.status !== undefined && !["active", "dismissed", "resolved"].includes(body.status)) {
    errors.push("Status must be active, dismissed or resolved");
  }

  if (body.notes !== undefined && typeof body.notes !== "string") {
    errors.push("Notes must be a string");
  }

  if (
    body.reminderDate !== undefined &&
    body.reminderDate !== null &&
    !isValidDate(body.reminderDate)
  ) {
    errors.push("Valid reminderDate is required");
  }

  const invalidFields = Object.keys(body).filter((field) => !allowedFields.includes(field));

  if (invalidFields.length > 0) {
    errors.push(`Invalid fields: ${invalidFields.join(", ")}`);
  }

  return errors;
};

export const validateGetExpiryAlerts = (query: any): string[] => {
  const errors: string[] = [];

  if (query.page !== undefined) {
    const page = Number(query.page);

    if (!Number.isInteger(page) || page < 1) {
      errors.push("Page must be a positive integer");
    }
  }

  if (query.limit !== undefined) {
    const limit = Number(query.limit);

    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      errors.push("Limit must be between 1 and 100");
    }
  }

  if (query.status !== undefined && !["active", "dismissed", "resolved"].includes(query.status)) {
    errors.push("Invalid status");
  }

  if (
    query.alertLevel !== undefined &&
    !["expired", "critical", "warning", "upcoming"].includes(query.alertLevel)
  ) {
    errors.push("Invalid alertLevel");
  }

  if (query.fromDate && !isValidDate(query.fromDate)) {
    errors.push("Invalid fromDate");
  }

  if (query.toDate && !isValidDate(query.toDate)) {
    errors.push("Invalid toDate");
  }

  if (query.fromDate && query.toDate && new Date(query.fromDate) > new Date(query.toDate)) {
    errors.push("fromDate cannot be after toDate");
  }

  return errors;
};
