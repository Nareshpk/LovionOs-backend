const allowedFields = [
  "customerName",
  "customerPhone",
  "items",
  "paidAmount",
  "paymentMethod",
  "notes",
];

const isObjectId = (value: unknown): boolean =>
  typeof value === "string" && /^[0-9a-fA-F]{24}$/.test(value);

const isValidPhone = (value: string): boolean => /^\+?[0-9]{10,15}$/.test(value);

export const validateCreateSale = (body: any): string[] => {
  const errors: string[] = [];

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return ["Invalid request body"];
  }

  Object.keys(body).forEach((key) => {
    if (!allowedFields.includes(key)) {
      errors.push(`Unknown field: ${key}`);
    }
  });

  if (!Array.isArray(body.items) || body.items.length === 0) {
    errors.push("At least one sale item is required");
  } else {
    body.items.forEach((item: any, index: number) => {
      if (!item || typeof item !== "object") {
        errors.push(`Invalid item at position ${index + 1}`);
        return;
      }

      if (!isObjectId(item.inventoryId)) {
        errors.push(`Invalid inventoryId at item ${index + 1}`);
      }

      if (!Number.isInteger(Number(item.quantity)) || Number(item.quantity) <= 0) {
        errors.push(`Quantity must be a positive integer at item ${index + 1}`);
      }

      if (
        item.discountPercent !== undefined &&
        (!Number.isFinite(Number(item.discountPercent)) ||
          Number(item.discountPercent) < 0 ||
          Number(item.discountPercent) > 100)
      ) {
        errors.push(`Invalid discountPercent at item ${index + 1}`);
      }

      if (
        item.taxPercent !== undefined &&
        (!Number.isFinite(Number(item.taxPercent)) ||
          Number(item.taxPercent) < 0 ||
          Number(item.taxPercent) > 100)
      ) {
        errors.push(`Invalid taxPercent at item ${index + 1}`);
      }

      Object.keys(item).forEach((key) => {
        if (!["inventoryId", "quantity", "discountPercent", "taxPercent"].includes(key)) {
          errors.push(`Unknown field '${key}' at item ${index + 1}`);
        }
      });
    });
  }

  if (body.customerPhone && !isValidPhone(String(body.customerPhone))) {
    errors.push("Invalid customer phone number");
  }

  if (
    body.paidAmount !== undefined &&
    (!Number.isFinite(Number(body.paidAmount)) || Number(body.paidAmount) < 0)
  ) {
    errors.push("paidAmount must be a non-negative number");
  }

  if (
    body.paymentMethod !== undefined &&
    !["cash", "upi", "card", "credit"].includes(body.paymentMethod)
  ) {
    errors.push("Invalid payment method");
  }

  if (body.customerName !== undefined && typeof body.customerName !== "string") {
    errors.push("customerName must be a string");
  }

  if (body.notes !== undefined && typeof body.notes !== "string") {
    errors.push("notes must be a string");
  }

  return errors;
};

export const validateUpdateSale = (body: any): string[] => {
  return validateCreateSale(body);
};

export const validateGetSales = (query: any): string[] => {
  const errors: string[] = [];

  if (
    query.page !== undefined &&
    (!Number.isInteger(Number(query.page)) || Number(query.page) < 1)
  ) {
    errors.push("page must be a positive integer");
  }

  if (
    query.limit !== undefined &&
    (!Number.isInteger(Number(query.limit)) || Number(query.limit) < 1 || Number(query.limit) > 100)
  ) {
    errors.push("limit must be between 1 and 100");
  }

  if (query.status !== undefined && !["completed", "cancelled"].includes(query.status)) {
    errors.push("Invalid sale status");
  }

  if (
    query.paymentMethod !== undefined &&
    !["cash", "upi", "card", "credit"].includes(query.paymentMethod)
  ) {
    errors.push("Invalid payment method");
  }

  if (query.fromDate && Number.isNaN(Date.parse(query.fromDate))) {
    errors.push("Invalid fromDate");
  }

  if (query.toDate && Number.isNaN(Date.parse(query.toDate))) {
    errors.push("Invalid toDate");
  }

  return errors;
};
