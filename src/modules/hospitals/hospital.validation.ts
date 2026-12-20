export interface HospitalInput {
  hospitalName: string;
  hospitalCode: string;
  registrationNumber: string;
  hospitalType: string;

  email: string;
  phone: string;
  website?: string;
  logo?: string;

  address: string;
  city: string;
  state: string;
  country: string;
  pincode: string;

  totalBeds: number;
  specialities?: string[];

  status?: "ACTIVE" | "INACTIVE";
}

const requiredFields = [
  "hospitalName",
  "hospitalCode",
  "registrationNumber",
  "hospitalType",
  "email",
  "phone",
  "address",
  "city",
  "state",
  "country",
  "pincode",
  "totalBeds",
];

const numericFields = ["totalBeds"];

const allowedHospitalTypes = [
  "MULTI_SPECIALITY",
  "GENERAL",
  "SPECIALITY",
  "SUPER_SPECIALITY",
  "CLINIC",
];

const allowedStatuses = ["ACTIVE", "INACTIVE"];

export const validateCreateHospital = (body: any): string[] => {
  const errors: string[] = [];

  for (const field of requiredFields) {
    if (body[field] === undefined || body[field] === null || body[field] === "") {
      errors.push(`${field} is required`);
    }
  }

  for (const field of numericFields) {
    if (
      body[field] !== undefined &&
      (!Number.isFinite(Number(body[field])) || Number(body[field]) < 0)
    ) {
      errors.push(`${field} must be a valid non-negative number`);
    }
  }

  if (body.hospitalType && !allowedHospitalTypes.includes(body.hospitalType)) {
    errors.push("Invalid hospital type");
  }

  if (body.status && !allowedStatuses.includes(body.status)) {
    errors.push("Invalid hospital status");
  }

  if (body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
    errors.push("Invalid email address");
  }

  if (body.website && !/^https?:\/\/.+/i.test(body.website)) {
    errors.push("Invalid website URL");
  }

  if (body.specialities !== undefined && !Array.isArray(body.specialities)) {
    errors.push("Specialities must be an array");
  }

  if (body.pincode && !/^[0-9]{6}$/.test(String(body.pincode))) {
    errors.push("Pincode must contain exactly 6 digits");
  }

  return errors;
};

export const validateUpdateHospital = (body: any): string[] => {
  const errors: string[] = [];

  const allowedFields = [...requiredFields, "website", "logo", "specialities", "status"];

  const invalidFields = Object.keys(body).filter((field) => !allowedFields.includes(field));

  if (invalidFields.length > 0) {
    errors.push(`Invalid fields: ${invalidFields.join(", ")}`);
  }

  if (Object.keys(body).length === 0) {
    errors.push("At least one field is required");
  }

  for (const field of numericFields) {
    if (
      body[field] !== undefined &&
      (!Number.isFinite(Number(body[field])) || Number(body[field]) < 0)
    ) {
      errors.push(`${field} must be a valid non-negative number`);
    }
  }

  if (body.hospitalType && !allowedHospitalTypes.includes(body.hospitalType)) {
    errors.push("Invalid hospital type");
  }

  if (body.status && !allowedStatuses.includes(body.status)) {
    errors.push("Invalid hospital status");
  }

  if (body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
    errors.push("Invalid email address");
  }

  if (body.website && !/^https?:\/\/.+/i.test(body.website)) {
    errors.push("Invalid website URL");
  }

  if (body.specialities !== undefined && !Array.isArray(body.specialities)) {
    errors.push("Specialities must be an array");
  }

  if (body.pincode && !/^[0-9]{6}$/.test(String(body.pincode))) {
    errors.push("Pincode must contain exactly 6 digits");
  }

  return errors;
};
