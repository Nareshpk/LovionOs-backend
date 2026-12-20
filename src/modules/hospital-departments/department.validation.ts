export interface DepartmentInput {
  departmentName: string;
  departmentCode: string;
  departmentType: string;
  description?: string;
  headOfDepartment?: string;
  phone?: string;
  email?: string;
  location?: string;
  status?: "ACTIVE" | "INACTIVE";
}

const requiredFields = ["departmentName", "departmentCode", "departmentType"];

const allowedDepartmentTypes = [
  "CLINICAL",
  "NON_CLINICAL",
  "DIAGNOSTIC",
  "ADMINISTRATIVE",
  "SUPPORT",
];

const allowedStatuses = ["ACTIVE", "INACTIVE"];

const validateCommonFields = (body: any): string[] => {
  const errors: string[] = [];

  if (body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) {
    errors.push("Invalid email address");
  }

  if (body.phone && !/^\+?[0-9]{10,15}$/.test(body.phone.trim())) {
    errors.push("Invalid phone number");
  }

  if (body.departmentType && !allowedDepartmentTypes.includes(body.departmentType)) {
    errors.push("Invalid department type");
  }

  if (body.status && !allowedStatuses.includes(body.status)) {
    errors.push("Invalid department status");
  }

  return errors;
};

// CREATE VALIDATION
export const validateCreateDepartment = (body: any): string[] => {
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
export const validateUpdateDepartment = (body: any): string[] => {
  const errors: string[] = [];

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return ["Invalid request body"];
  }

  const allowedFields = [
    ...requiredFields,
    "description",
    "headOfDepartment",
    "phone",
    "email",
    "location",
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
