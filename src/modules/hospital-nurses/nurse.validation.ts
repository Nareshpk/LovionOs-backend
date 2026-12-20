import type { EmploymentType, NurseGender, NurseShift, NurseStatus } from "./nurse.model";

export interface NurseInput {
  departmentId?: string;
  wardId?: string;
  registrationNumber: string;
  firstName: string;
  lastName: string;
  gender: NurseGender;
  dateOfBirth?: string | null;
  qualification: string[];
  specialization?: string;
  experienceYears?: number;
  phone: string;
  alternatePhone?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  joiningDate?: string | null;
  shift?: NurseShift;
  employmentType?: EmploymentType;
  status?: NurseStatus;
}

const allowed = [
  "departmentId",
  "wardId",
  "registrationNumber",
  "firstName",
  "lastName",
  "gender",
  "dateOfBirth",
  "qualification",
  "specialization",
  "experienceYears",
  "phone",
  "alternatePhone",
  "email",
  "address",
  "city",
  "state",
  "pincode",
  "joiningDate",
  "shift",
  "employmentType",
  "status",
];

const genders: NurseGender[] = ["MALE", "FEMALE", "OTHER"];
const statuses: NurseStatus[] = ["ACTIVE", "INACTIVE", "ON_LEAVE"];
const shifts: NurseShift[] = ["MORNING", "EVENING", "NIGHT", "ROTATIONAL"];
const employmentTypes: EmploymentType[] = ["FULL_TIME", "PART_TIME", "CONTRACT", "TEMPORARY"];

const objectIdRegex = /^[a-f\d]{24}$/i;
const phoneRegex = /^\+?[0-9]{10,15}$/;
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validDate(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "" && !Number.isNaN(Date.parse(value));
}

function validate(data: unknown, partial: boolean) {
  const errors: string[] = [];
  const value: Record<string, unknown> = {};

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return {
      valid: false,
      errors: ["Request body must be a JSON object."],
      value: {} as Partial<NurseInput>,
    };
  }

  const body = data as Record<string, unknown>;

  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) {
      errors.push(`Unknown field: ${key}`);
    }
  }

  const requiredFields = [
    "registrationNumber",
    "firstName",
    "lastName",
    "gender",
    "phone",
    "qualification",
  ];

  for (const key of requiredFields) {
    const item = body[key];

    if (
      !partial &&
      (item === undefined ||
        item === null ||
        item === "" ||
        (Array.isArray(item) && item.length === 0))
    ) {
      errors.push(`${key} is required.`);
    }

    if (
      partial &&
      item !== undefined &&
      (item === null || item === "" || (Array.isArray(item) && item.length === 0))
    ) {
      errors.push(`${key} cannot be empty.`);
    }
  }

  const stringFields = [
    "departmentId",
    "wardId",
    "registrationNumber",
    "firstName",
    "lastName",
    "specialization",
    "phone",
    "alternatePhone",
    "email",
    "address",
    "city",
    "state",
    "pincode",
  ];

  for (const key of stringFields) {
    if (body[key] !== undefined) {
      if (typeof body[key] !== "string") {
        errors.push(`${key} must be a string.`);
      } else {
        value[key] = body[key].trim();
      }
    }
  }

  for (const key of ["departmentId", "wardId"]) {
    if (value[key] && !objectIdRegex.test(value[key] as string)) {
      errors.push(`${key} must be a valid MongoDB ObjectId.`);
    }
  }

  if (body.gender !== undefined) {
    if (!genders.includes(body.gender as NurseGender)) {
      errors.push(`gender must be one of ${genders.join(", ")}.`);
    } else {
      value.gender = body.gender;
    }
  }

  if (body.status !== undefined) {
    if (!statuses.includes(body.status as NurseStatus)) {
      errors.push(`status must be one of ${statuses.join(", ")}.`);
    } else {
      value.status = body.status;
    }
  }

  if (body.shift !== undefined) {
    if (!shifts.includes(body.shift as NurseShift)) {
      errors.push(`shift must be one of ${shifts.join(", ")}.`);
    } else {
      value.shift = body.shift;
    }
  }

  if (body.employmentType !== undefined) {
    if (!employmentTypes.includes(body.employmentType as EmploymentType)) {
      errors.push(`employmentType must be one of ${employmentTypes.join(", ")}.`);
    } else {
      value.employmentType = body.employmentType;
    }
  }

  for (const key of ["dateOfBirth", "joiningDate"] as const) {
    if (body[key] !== undefined) {
      if (body[key] === "") {
        value[key] = null;
      } else if (!validDate(body[key])) {
        errors.push(`${key} must be a valid date.`);
      } else {
        const date = new Date(body[key]);

        if (key === "dateOfBirth" && date.getTime() > Date.now()) {
          errors.push("dateOfBirth cannot be in the future.");
        } else {
          value[key] = date.toISOString();
        }
      }
    }
  }

  if (body.qualification !== undefined) {
    if (
      !Array.isArray(body.qualification) ||
      !body.qualification.every((item) => typeof item === "string" && item.trim())
    ) {
      errors.push("qualification must be an array of non-empty strings.");
    } else {
      value.qualification = body.qualification.map((item: string) => item.trim());
    }
  }

  if (body.experienceYears !== undefined) {
    const years = Number(body.experienceYears);

    if (!Number.isFinite(years) || years < 0 || years > 70) {
      errors.push("experienceYears must be between 0 and 70.");
    } else {
      value.experienceYears = years;
    }
  }

  for (const key of ["phone", "alternatePhone"] as const) {
    const phone = body[key];

    if (
      phone !== undefined &&
      phone !== "" &&
      (typeof phone !== "string" || !phoneRegex.test(phone.trim()))
    ) {
      errors.push(`${key} must contain 10 to 15 digits, optionally starting with +.`);
    }
  }

  if (
    body.email !== undefined &&
    body.email !== "" &&
    (typeof body.email !== "string" || !emailRegex.test(body.email.trim()))
  ) {
    errors.push("email must be a valid email address.");
  }

  if (body.pincode !== undefined && body.pincode !== "") {
    if (!/^[0-9]{6}$/.test(String(body.pincode).trim())) {
      errors.push("pincode must contain exactly 6 digits.");
    }
  }

  if (!partial) {
    if (body.status === undefined) value.status = "ACTIVE";
    if (body.shift === undefined) value.shift = "ROTATIONAL";
    if (body.employmentType === undefined) {
      value.employmentType = "FULL_TIME";
    }
    if (body.experienceYears === undefined) value.experienceYears = 0;
  }

  return {
    valid: errors.length === 0,
    errors,
    value: value as Partial<NurseInput>,
  };
}

export const validateCreateNurse = (data: unknown) => validate(data, false);

export const validateUpdateNurse = (data: unknown) => validate(data, true);
