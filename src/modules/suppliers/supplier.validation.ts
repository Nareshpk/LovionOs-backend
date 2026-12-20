const requiredFields = ["supplierName", "phone"];

const allowedFields = [
  "supplierName",
  "contactPerson",
  "phone",
  "alternatePhone",
  "email",
  "gstNumber",
  "drugLicenseNumber",
  "address",
  "city",
  "state",
  "pincode",
  "openingBalance",
  "notes",
  "status",
];

const optionalStringFields = [
  "contactPerson",
  "alternatePhone",
  "email",
  "gstNumber",
  "drugLicenseNumber",
  "address",
  "city",
  "state",
  "pincode",
  "notes",
];

const isValidNumber = (value: unknown) =>
  value !== undefined &&
  value !== null &&
  value !== "" &&
  Number.isFinite(Number(value)) &&
  Number(value) >= 0;

const isValidPhone = (value: unknown) =>
  typeof value === "string" && /^\+?[0-9]{10,15}$/.test(value.trim());

const validateSupplierFields = (body: any, isUpdate = false): string[] => {
  const errors: string[] = [];

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return ["Invalid request body"];
  }

  // Check unknown fields
  const invalidFields = Object.keys(body).filter((field) => !allowedFields.includes(field));

  if (invalidFields.length > 0) {
    errors.push(`Invalid fields: ${invalidFields.join(", ")}`);
  }

  // Required fields for create
  if (!isUpdate) {
    for (const field of requiredFields) {
      if (body[field] === undefined || body[field] === null || body[field] === "") {
        errors.push(`${field} is required`);
      }
    }
  }

  // Supplier name
  if (body.supplierName !== undefined) {
    if (typeof body.supplierName !== "string" || !body.supplierName.trim()) {
      errors.push("Supplier name must be a valid string");
    } else if (body.supplierName.trim().length > 150) {
      errors.push("Supplier name cannot exceed 150 characters");
    }
  }

  // Phone
  if (body.phone !== undefined) {
    if (!isValidPhone(body.phone)) {
      errors.push("Phone must contain 10 to 15 digits and may start with +");
    }
  }

  // Optional string fields
  for (const field of optionalStringFields) {
    const value = body[field];

    if (value === undefined || value === null || value === "") {
      continue;
    }

    if (typeof value !== "string") {
      errors.push(`${field} must be a string`);
      continue;
    }

    const maxLengths: Record<string, number> = {
      contactPerson: 100,
      alternatePhone: 16,
      email: 150,
      gstNumber: 15,
      drugLicenseNumber: 50,
      address: 500,
      city: 100,
      state: 100,
      pincode: 6,
      notes: 1000,
    };

    if (value.trim().length > maxLengths[field]) {
      errors.push(`${field} cannot exceed ${maxLengths[field]} characters`);
    }
  }

  // Alternate phone
  if (
    body.alternatePhone !== undefined &&
    body.alternatePhone !== null &&
    body.alternatePhone !== ""
  ) {
    if (!isValidPhone(body.alternatePhone)) {
      errors.push("Invalid alternate phone number");
    }
  }

  // Email
  if (body.email !== undefined && body.email !== null && body.email !== "") {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(body.email.trim())) {
      errors.push("Invalid email address");
    }
  }

  // GST number
  if (body.gstNumber !== undefined && body.gstNumber !== null && body.gstNumber !== "") {
    const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/i;

    if (!gstRegex.test(body.gstNumber.trim())) {
      errors.push("Invalid GST number");
    }
  }

  // Pincode
  if (body.pincode !== undefined && body.pincode !== null && body.pincode !== "") {
    if (!/^[0-9]{6}$/.test(body.pincode.trim())) {
      errors.push("Pincode must contain exactly 6 digits");
    }
  }

  // Opening balance
  if (body.openingBalance !== undefined) {
    if (!isValidNumber(body.openingBalance)) {
      errors.push("Opening balance must be a valid non-negative number");
    }
  }

  // Status
  if (body.status !== undefined && !["active", "inactive"].includes(body.status)) {
    errors.push("Status must be active or inactive");
  }

  return errors;
};

// CREATE VALIDATION
export const validateCreateSupplier = (body: any): string[] => {
  return validateSupplierFields(body, false);
};

// UPDATE VALIDATION
export const validateUpdateSupplier = (body: any): string[] => {
  const errors: string[] = [];

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return ["Invalid request body"];
  }

  if (Object.keys(body).length === 0) {
    errors.push("At least one field is required");
    return errors;
  }

  errors.push(...validateSupplierFields(body, true));

  return errors;
};

// GET SUPPLIERS VALIDATION
export const validateGetSuppliers = (query: any): string[] => {
  const errors: string[] = [];

  if (query.page !== undefined) {
    if (!Number.isInteger(Number(query.page)) || Number(query.page) < 1) {
      errors.push("Page must be a positive integer");
    }
  }

  if (query.limit !== undefined) {
    if (
      !Number.isInteger(Number(query.limit)) ||
      Number(query.limit) < 1 ||
      Number(query.limit) > 100
    ) {
      errors.push("Limit must be between 1 and 100");
    }
  }

  if (query.status !== undefined && !["active", "inactive"].includes(query.status)) {
    errors.push("Status must be active or inactive");
  }

  return errors;
};
