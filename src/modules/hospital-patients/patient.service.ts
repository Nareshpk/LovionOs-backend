import { randomBytes } from "crypto";
import { Types } from "mongoose";
import Hospital from "../hospitals/hospital.model";
import HospitalPatient from "./patient.model";
import type { PatientInput } from "./patient.validation";

class HttpError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) { super(message); this.statusCode = statusCode; }
}

async function getOwnerHospital(ownerId: string) {
  if (!Types.ObjectId.isValid(ownerId)) throw new HttpError("Invalid authenticated user.", 401);
  const hospital = await Hospital.findOne({ ownerId: new Types.ObjectId(ownerId) }).select("_id");
  if (!hospital) throw new HttpError("Hospital profile not found for this user.", 404);
  return hospital;
}

async function generateUHID(hospitalId: Types.ObjectId) {
  for (let i = 0; i < 5; i++) {
    const date = new Date().toISOString().slice(2, 10).replace(/-/g, "");
    const uhid = `PT-${date}-${randomBytes(3).toString("hex").toUpperCase()}`;
    if (!(await HospitalPatient.exists({ hospitalId, uhid }))) return uhid;
  }
  throw new HttpError("Unable to generate a unique UHID. Please retry.", 500);
}

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface PatientFilters {
  page?: number; limit?: number; search?: string; status?: string; gender?: string; bloodGroup?: string;
}

export async function createPatient(ownerId: string, input: PatientInput) {
  const hospital = await getOwnerHospital(ownerId);
  const uhid = await generateUHID(hospital._id);
  return HospitalPatient.create({
    ...input,
    hospitalId: hospital._id,
    uhid,
    email: input.email?.trim().toLowerCase() || "",
    country: input.country || "India",
    bloodGroup: input.bloodGroup || "UNKNOWN",
    status: input.status || "ACTIVE",
  });
}

export async function getPatients(ownerId: string, filters: PatientFilters = {}) {
  const hospital = await getOwnerHospital(ownerId);
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 10));
  const query: Record<string, unknown> = { hospitalId: hospital._id };
  if (filters.status) query.status = filters.status;
  if (filters.gender) query.gender = filters.gender;
  if (filters.bloodGroup) query.bloodGroup = filters.bloodGroup;
  if (filters.search?.trim()) {
    const regex = new RegExp(escapeRegex(filters.search.trim()), "i");
    query.$or = [{ uhid: regex }, { firstName: regex }, { lastName: regex }, { phone: regex }, { email: regex }];
  }
  const [patients, total] = await Promise.all([
    HospitalPatient.find(query).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    HospitalPatient.countDocuments(query),
  ]);
  return { patients, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

export async function getPatientById(ownerId: string, patientId: string) {
  const hospital = await getOwnerHospital(ownerId);
  if (!Types.ObjectId.isValid(patientId)) throw new HttpError("Invalid patient ID.");
  const patient = await HospitalPatient.findOne({ _id: new Types.ObjectId(patientId), hospitalId: hospital._id }).lean();
  if (!patient) throw new HttpError("Patient not found.", 404);
  return patient;
}

export async function updatePatient(ownerId: string, patientId: string, input: Partial<PatientInput>) {
  const hospital = await getOwnerHospital(ownerId);
  if (!Types.ObjectId.isValid(patientId)) throw new HttpError("Invalid patient ID.");
  const patient = await HospitalPatient.findOne({ _id: new Types.ObjectId(patientId), hospitalId: hospital._id });
  if (!patient) throw new HttpError("Patient not found.", 404);

  const fields = [
    "firstName", "lastName", "gender", "dateOfBirth", "bloodGroup", "phone",
    "alternatePhone", "email", "address", "city", "state", "country", "pincode",
    "emergencyContact", "allergies", "medicalConditions", "currentMedications", "insurance", "status",
  ] as const;

  for (const field of fields) {
    if (input[field] !== undefined) {
      if (field === "email") patient.email = String(input.email || "").trim().toLowerCase();
      else (patient as unknown as Record<string, unknown>)[field] = input[field];
    }
  }
  await patient.save();
  return patient;
}

export async function deactivatePatient(ownerId: string, patientId: string) {
  const hospital = await getOwnerHospital(ownerId);
  if (!Types.ObjectId.isValid(patientId)) throw new HttpError("Invalid patient ID.");
  const patient = await HospitalPatient.findOne({ _id: new Types.ObjectId(patientId), hospitalId: hospital._id });
  if (!patient) throw new HttpError("Patient not found.", 404);
  patient.status = "INACTIVE";
  await patient.save();
  return { message: "Patient deactivated successfully." };
}
