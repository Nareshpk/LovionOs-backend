export interface BranchInput {
  hospitalId?: string;

  branchName: string;
  branchCode: string;
  registrationNumber?: string;
  contactPerson?: string;

  phone: string;
  alternatePhone?: string;
  email?: string;

  address: string;
  city: string;
  state: string;
  country: string;
  pincode: string;

  totalBeds: number;

  status?: "ACTIVE" | "INACTIVE";
}

const requiredFields = [
  "branchName",
  "branchCode",
  "phone",
  "address",
  "city",
  "state",
  "country",
  "pincode",
  "totalBeds",
];

const allowedStatuses = ["ACTIVE", "INACTIVE"];

const validateCommonFields = (body: any): string[] => {
  const errors: string[] = [];

  if (body.phone && !/^\+?[0-9]{10,15}$/.test(String(body.phone).trim())) {
    errors.push("Invalid phone number");
  }

  if (body.alternatePhone && !/^\+?[0-9]{10,15}$/.test(String(body.alternatePhone).trim())) {
    errors.push("Invalid alternate phone number");
  }

  if (body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
    errors.push("Invalid email address");
  }

  if (body.pincode !== undefined && !/^[0-9]{6}$/.test(String(body.pincode))) {
    errors.push("Pincode must contain exactly 6 digits");
  }

  if (
    body.totalBeds !== undefined &&
    (!Number.isInteger(Number(body.totalBeds)) || Number(body.totalBeds) < 0)
  ) {
    errors.push("Total beds must be a valid non-negative integer");
  }

  if (body.status && !allowedStatuses.includes(body.status)) {
    errors.push("Invalid branch status");
  }

  return errors;
};

// CREATE VALIDATION
export const validateCreateBranch = (body: any): string[] => {
  const errors: string[] = [];

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return ["Invalid request body"];
  }

  for (const field of requiredFields) {
    if (body[field] === undefined || body[field] === null || String(body[field]).trim() === "") {
      errors.push(`${field} is required`);
    }
  }

  errors.push(...validateCommonFields(body));

  return errors;
};

// UPDATE VALIDATION
export const validateUpdateBranch = (body: any): string[] => {
  const errors: string[] = [];

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return ["Invalid request body"];
  }

  const allowedFields = [
    ...requiredFields,
    "registrationNumber",
    "contactPerson",
    "alternatePhone",
    "email",
    "status",
  ];

  const invalidFields = Object.keys(body).filter((field) => !allowedFields.includes(field));

  if (invalidFields.length > 0) {
    errors.push(`Invalid fields: ${invalidFields.join(", ")}`);
  }

  if (Object.keys(body).length === 0) {
    errors.push("At least one field is required");
  }

  // Do not allow empty values for supplied required fields
  for (const field of requiredFields) {
    if (body[field] !== undefined && (body[field] === null || String(body[field]).trim() === "")) {
      errors.push(`${field} cannot be empty`);
    }
  }

  errors.push(...validateCommonFields(body));

  return errors;
};
