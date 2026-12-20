const allowedFields = [
  "customerName",
  "phone",
  "alternatePhone",
  "email",
  "gstNumber",
  "address",
  "city",
  "state",
  "pincode",
  "openingBalance",
  "notes",
  "status",
];

const isValidPhone = (value: string): boolean => /^\+?[0-9]{10,15}$/.test(value);

const isValidEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const isValidGST = (value: string): boolean =>
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/i.test(value);

const validateFields = (body: any, isCreate: boolean): string[] => {
  const errors: string[] = [];

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return ["Invalid request body"];
  }

  Object.keys(body).forEach((key) => {
    if (!allowedFields.includes(key)) {
      errors.push(`Unknown field: ${key}`);
    }
  });

  if (isCreate || body.customerName !== undefined) {
    if (typeof body.customerName !== "string" || !body.customerName.trim()) {
      errors.push("Customer name is required");
    } else if (body.customerName.trim().length > 120) {
      errors.push("Customer name cannot exceed 120 characters");
    }
  }

  if (isCreate || body.phone !== undefined) {
    if (typeof body.phone !== "string" || !body.phone.trim()) {
      errors.push("Phone number is required");
    } else if (!isValidPhone(body.phone.trim())) {
      errors.push("Phone must contain 10 to 15 digits");
    }
  }

  if (body.alternatePhone !== undefined && body.alternatePhone !== "") {
    if (typeof body.alternatePhone !== "string" || !isValidPhone(body.alternatePhone.trim())) {
      errors.push("Invalid alternate phone number");
    }
  }

  if (body.email !== undefined && body.email !== "") {
    if (typeof body.email !== "string" || !isValidEmail(body.email.trim())) {
      errors.push("Invalid email address");
    }
  }

  if (body.gstNumber !== undefined && body.gstNumber !== "") {
    if (typeof body.gstNumber !== "string" || !isValidGST(body.gstNumber.trim())) {
      errors.push("Invalid GST number");
    }
  }

  if (body.pincode !== undefined && body.pincode !== "") {
    if (typeof body.pincode !== "string" || !/^[0-9]{6}$/.test(body.pincode.trim())) {
      errors.push("Pincode must contain exactly 6 digits");
    }
  }

  if (body.openingBalance !== undefined) {
    const balance = Number(body.openingBalance);

    if (!Number.isFinite(balance) || balance < 0) {
      errors.push("Opening balance must be a non-negative number");
    }
  }

  if (body.status !== undefined && !["active", "inactive"].includes(body.status)) {
    errors.push("Status must be active or inactive");
  }

  const stringFields = [
    "customerName",
    "phone",
    "alternatePhone",
    "email",
    "gstNumber",
    "address",
    "city",
    "state",
    "pincode",
    "notes",
  ];

  stringFields.forEach((field) => {
    if (body[field] !== undefined && typeof body[field] !== "string") {
      errors.push(`${field} must be a string`);
    }
  });

  return errors;
};

export const validateCreateCustomer = (body: any): string[] => validateFields(body, true);

export const validateUpdateCustomer = (body: any): string[] => validateFields(body, false);

export const validateGetCustomers = (query: any): string[] => {
  const errors: string[] = [];

  if (
    query.page !== undefined &&
    (!Number.isInteger(Number(query.page)) || Number(query.page) < 1)
  ) {
    errors.push("Page must be a positive integer");
  }

  if (
    query.limit !== undefined &&
    (!Number.isInteger(Number(query.limit)) || Number(query.limit) < 1 || Number(query.limit) > 100)
  ) {
    errors.push("Limit must be between 1 and 100");
  }

  if (query.status !== undefined && !["active", "inactive"].includes(query.status)) {
    errors.push("Invalid customer status");
  }

  return errors;
};
