import type { Response, NextFunction } from "express";
import type { AuthRequest } from "../../middleware/auth.middleware";
import {
  createPatient as createPatientService,
  getPatients as getPatientsService,
  getPatientById as getPatientByIdService,
  updatePatient as updatePatientService,
  deactivatePatient as deactivatePatientService,
} from "./patient.service";
import { validateCreatePatient, validateUpdatePatient } from "./patient.validation";
import type { PatientInput } from "./patient.validation";

function getUserId(req: AuthRequest) {
  const id = req.authUser?.id;
  if (!id) {
    const error = new Error("Unauthorized: user not found.");
    (error as Error & { statusCode?: number }).statusCode = 401;
    throw error;
  }
  return id;
}

export async function createPatient(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const result = validateCreatePatient(req.body);
    if (!result.valid) return res.status(400).json({ success: false, message: "Validation failed.", errors: result.errors });
    const patient = await createPatientService(getUserId(req), result.value as PatientInput);
    return res.status(201).json({ success: true, message: "Patient registered successfully.", patient });
  } catch (error) { return next(error); }
}

export async function getPatients(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    const gender = typeof req.query.gender === "string" ? req.query.gender : undefined;
    const bloodGroup = typeof req.query.bloodGroup === "string" ? req.query.bloodGroup : undefined;
    const statuses = ["ACTIVE", "INACTIVE", "DECEASED"];
    const genders = ["MALE", "FEMALE", "OTHER"];
    const bloodGroups = ["A_POSITIVE", "A_NEGATIVE", "B_POSITIVE", "B_NEGATIVE", "AB_POSITIVE", "AB_NEGATIVE", "O_POSITIVE", "O_NEGATIVE", "UNKNOWN"];
    if (status && !statuses.includes(status)) return res.status(400).json({ success: false, message: "Invalid patient status." });
    if (gender && !genders.includes(gender)) return res.status(400).json({ success: false, message: "Invalid patient gender." });
    if (bloodGroup && !bloodGroups.includes(bloodGroup)) return res.status(400).json({ success: false, message: "Invalid blood group." });

    const result = await getPatientsService(getUserId(req), {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      status, gender, bloodGroup,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) { return next(error); }
}

export async function getPatientById(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const patient = await getPatientByIdService(getUserId(req), req.params.id);
    return res.status(200).json({ success: true, patient });
  } catch (error) { return next(error); }
}

export async function updatePatient(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const result = validateUpdatePatient(req.body);
    if (!result.valid) return res.status(400).json({ success: false, message: "Validation failed.", errors: result.errors });
    if (!Object.keys(result.value).length) return res.status(400).json({ success: false, message: "At least one field is required for update." });
    const patient = await updatePatientService(getUserId(req), req.params.id, result.value);
    return res.status(200).json({ success: true, message: "Patient updated successfully.", patient });
  } catch (error) { return next(error); }
}

export async function deactivatePatient(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const result = await deactivatePatientService(getUserId(req), req.params.id);
    return res.status(200).json({ success: true, ...result });
  } catch (error) { return next(error); }
}
