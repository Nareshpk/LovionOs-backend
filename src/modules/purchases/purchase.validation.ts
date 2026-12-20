import mongoose from "mongoose";

const requiredFields = ["supplierName", "purchaseDate", "items"];

const allowedFields = [
  "supplierName",
  "supplierInvoiceNumber",
  "purchaseDate",
  "items",
  "discountAmount",
  "paidAmount",
  "notes",
];

const itemFields = [
  "medicineId",
  "batchNumber",
  "expiryDate",
  "quantity",
  "freeQuantity",
  "purchasePrice",
  "sellingPrice",
  "mrp",
  "taxRate",
  "discountAmount",
];

const isValidNumber = (value: unknown) =>
  value !== undefined &&
  value !== null &&
  value !== "" &&
  Number.isFinite(Number(value)) &&
  Number(value) >= 0;

const validateItems = (items: any[]): string[] => {
  const errors: string[] = [];

  if (!Array.isArray(items) || items.length === 0) {
    return ["At least one purchase item is required"];
  }

  items.forEach((item, index) => {
    const prefix = `items[${index}]`;

    for (const field of itemFields) {
      if (item[field] === undefined || item[field] === null || item[field] === "") {
        if (["freeQuantity", "taxRate", "discountAmount"].includes(field)) {
          continue;
        }

        errors.push(`${prefix}.${field} is required`);
      }
    }

    if (item.medicineId && !mongoose.Types.ObjectId.isValid(item.medicineId)) {
      errors.push(`${prefix}.medicineId is invalid`);
    }

    for (const field of [
      "quantity",
      "freeQuantity",
      "purchasePrice",
      "sellingPrice",
      "mrp",
      "taxRate",
      "discountAmount",
    ]) {
      if (item[field] !== undefined && !isValidNumber(item[field])) {
        errors.push(`${prefix}.${field} must be a non-negative number`);
      }
    }

    if (Number(item.quantity) < 1) {
      errors.push(`${prefix}.quantity must be at least 1`);
    }

    if (Number(item.taxRate || 0) > 100) {
      errors.push(`${prefix}.taxRate cannot exceed 100`);
    }

    if (item.expiryDate && Number.isNaN(Date.parse(item.expiryDate))) {
      errors.push(`${prefix}.expiryDate is invalid`);
    }

    if (
      item.sellingPrice !== undefined &&
      item.mrp !== undefined &&
      Number(item.sellingPrice) > Number(item.mrp)
    ) {
      errors.push(`${prefix}.sellingPrice cannot exceed MRP`);
    }
  });

  return errors;
};

export const validateCreatePurchase = (body: any): string[] => {
  const errors: string[] = [];

  for (const field of requiredFields) {
    if (body[field] === undefined || body[field] === null || body[field] === "") {
      errors.push(`${field} is required`);
    }
  }

  if (body.purchaseDate && Number.isNaN(Date.parse(body.purchaseDate))) {
    errors.push("Invalid purchase date");
  }

  if (body.items !== undefined) {
    errors.push(...validateItems(body.items));
  }

  for (const field of ["discountAmount", "paidAmount"]) {
    if (body[field] !== undefined && !isValidNumber(body[field])) {
      errors.push(`${field} must be a valid non-negative number`);
    }
  }

  const invalidFields = Object.keys(body).filter((field) => !allowedFields.includes(field));

  if (invalidFields.length > 0) {
    errors.push(`Invalid fields: ${invalidFields.join(", ")}`);
  }

  return errors;
};

export const validateUpdatePurchase = (body: any): string[] => {
  const errors: string[] = [];

  const invalidFields = Object.keys(body).filter((field) => !allowedFields.includes(field));

  if (invalidFields.length > 0) {
    errors.push(`Invalid fields: ${invalidFields.join(", ")}`);
  }

  if (Object.keys(body).length === 0) {
    errors.push("At least one field is required");
  }

  if (body.purchaseDate && Number.isNaN(Date.parse(body.purchaseDate))) {
    errors.push("Invalid purchase date");
  }

  if (body.items !== undefined) {
    errors.push(...validateItems(body.items));
  }

  for (const field of ["discountAmount", "paidAmount"]) {
    if (body[field] !== undefined && !isValidNumber(body[field])) {
      errors.push(`${field} must be a valid non-negative number`);
    }
  }

  return errors;
};
