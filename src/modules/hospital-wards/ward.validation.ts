export interface WardInput {
  wardName: string;
  wardCode: string;
  wardType: string;
  departmentId?: string;
  floor: string;
  totalBeds: number;
  description?: string;
  nurseInCharge?: string;
  phone?: string;
  status?: "ACTIVE" | "INACTIVE";
}

const requiredFields = ["wardName", "wardCode", "wardType", "floor", "totalBeds"];

const allowedWardTypes = [
  "GENERAL",
  "PRIVATE",
  "SEMI_PRIVATE",
  "ICU",
  "NICU",
  "PICU",
  "EMERGENCY",
  "MATERNITY",
  "ISOLATION",
  "SPECIALITY",
];

const allowedStatuses = ["ACTIVE", "INACTIVE"];

const validateCommonFields = (body: any): string[] => {
  const errors: string[] = [];

  if (body.wardType && !allowedWardTypes.includes(body.wardType)) {
    errors.push("Invalid ward type");
  }

  if (body.phone && !/^\+?[0-9]{10,15}$/.test(String(body.phone).trim())) {
    errors.push("Invalid phone number");
  }

  if (
    body.totalBeds !== undefined &&
    (!Number.isInteger(Number(body.totalBeds)) || Number(body.totalBeds) < 0)
  ) {
    errors.push("Total beds must be a valid non-negative integer");
  }

  if (body.status && !allowedStatuses.includes(body.status)) {
    errors.push("Invalid ward status");
  }

  if (
    body.departmentId !== undefined &&
    body.departmentId !== "" &&
    typeof body.departmentId !== "string"
  ) {
    errors.push("Invalid department ID");
  }

  return errors;
};

// CREATE VALIDATION
export const validateCreateWard = (body: any): string[] => {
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
export const validateUpdateWard = (body: any): string[] => {
  const errors: string[] = [];

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return ["Invalid request body"];
  }

  const allowedFields = [
    ...requiredFields,
    "departmentId",
    "description",
    "nurseInCharge",
    "phone",
    "status",
  ];

  const invalidFields = Object.keys(body).filter((field) => !allowedFields.includes(field));

  if (invalidFields.length > 0) {
    errors.push(`Invalid fields: ${invalidFields.join(", ")}`);
  }

  if (Object.keys(body).length === 0) {
    errors.push("At least one field is required");
  }

  for (const field of requiredFields) {
    if (body[field] !== undefined && (body[field] === null || String(body[field]).trim() === "")) {
      errors.push(`${field} cannot be empty`);
    }
  }

  errors.push(...validateCommonFields(body));

  return errors;
};
