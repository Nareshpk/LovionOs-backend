import type { Response, NextFunction } from "express";
import fs from "fs/promises";
import path from "path";
import { Types } from "mongoose";

import type { AuthRequest } from "../../middleware/auth.middleware";
import Hospital from "../hospitals/hospital.model";

import {
  createDoctor as createDoctorService,
  getDoctors as getDoctorsService,
  getDoctorById as getDoctorByIdService,
  updateDoctor as updateDoctorService,
  deleteDoctor as deleteDoctorService,
  addDoctorCertificates as addDoctorCertificatesService,
  deleteDoctorCertificate as deleteDoctorCertificateService,
} from "./doctor.service";

import { validateCreateDoctor, validateUpdateDoctor } from "./doctor.validation";

import type {
  IDoctorCertificate,
  DoctorCertificateType,
  DoctorCertificateMimeType,
} from "./doctor.model";

// -----------------------------------------------------
// TYPES
// -----------------------------------------------------

interface AuthUserData {
  id?: string;
  sub?: string;
  role?: string;
  accountType?: string;
  hospitalId?: string;
}

interface CertificateMetadata {
  certificateName: string;
  certificateType: DoctorCertificateType;
}

// -----------------------------------------------------
// ERROR HELPER
// -----------------------------------------------------

function httpError(message: string, statusCode: number) {
  const error = new Error(message) as Error & {
    statusCode?: number;
  };

  error.statusCode = statusCode;
  return error;
}

// -----------------------------------------------------
// AUTHENTICATED USER
// -----------------------------------------------------

function getAuthUser(req: AuthRequest): AuthUserData {
  const authUser = req.authUser as AuthUserData | undefined;

  if (!authUser) {
    throw httpError("Unauthorized. Please login again.", 401);
  }

  const userId = authUser.id || authUser.sub;

  if (!userId) {
    throw httpError("User ID missing from authentication token.", 401);
  }

  return {
    ...authUser,
    id: userId,
    role: String(authUser.role || "")
      .trim()
      .toUpperCase(),
    accountType: String(authUser.accountType || "")
      .trim()
      .toUpperCase(),
  };
}

// -----------------------------------------------------
// MULTER FILE HELPERS
// -----------------------------------------------------

function getUploadedFiles(req: AuthRequest): Express.Multer.File[] {
  const files = req.files;

  if (!files) return [];

  if (Array.isArray(files)) {
    return files;
  }

  return Object.values(files).flat();
}

function getProfileImage(req: AuthRequest): Express.Multer.File | undefined {
  return getUploadedFiles(req).find((file) => file.fieldname === "profileImage");
}

function getCertificateFiles(req: AuthRequest): Express.Multer.File[] {
  return getUploadedFiles(req).filter((file) => file.fieldname === "certificates");
}

// -----------------------------------------------------
// FILE CLEANUP
// -----------------------------------------------------

async function removeUploadedFiles(files: Express.Multer.File[]): Promise<void> {
  await Promise.all(
    files.map(async (file) => {
      try {
        await fs.unlink(file.path);
      } catch {
        // Ignore cleanup errors.
      }
    }),
  );
}

// -----------------------------------------------------
// MULTIPART BODY HELPERS
// -----------------------------------------------------

function normalizeMultipartBody(body: Record<string, unknown>): Record<string, unknown> {
  const normalized = { ...body };

  if (typeof normalized.qualification === "string") {
    try {
      normalized.qualification = JSON.parse(normalized.qualification);
    } catch {
      throw httpError("qualification must be a valid JSON array.", 400);
    }
  }

  return normalized;
}

// -----------------------------------------------------
// CERTIFICATE METADATA PARSER
// -----------------------------------------------------

const allowedCertificateTypes: DoctorCertificateType[] = [
  "MEDICAL_DEGREE",
  "SPECIALIZATION",
  "MEDICAL_REGISTRATION",
  "EXPERIENCE",
  "OTHER",
];

function parseCertificateMetadata(
  rawMetadata: unknown,
  files: Express.Multer.File[],
): CertificateMetadata[] {
  if (files.length === 0) {
    return [];
  }

  if (typeof rawMetadata !== "string") {
    throw httpError("certificatesMetadata is required when uploading certificates.", 400);
  }

  let metadata: unknown;

  try {
    metadata = JSON.parse(rawMetadata);
  } catch {
    throw httpError("certificatesMetadata must be valid JSON.", 400);
  }

  if (!Array.isArray(metadata) || metadata.length !== files.length) {
    throw httpError("Each uploaded certificate must have matching metadata.", 400);
  }

  return metadata.map((item: unknown, index: number) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw httpError(`Invalid certificate metadata at position ${index + 1}.`, 400);
    }

    const certificate = item as Record<string, unknown>;

    if (typeof certificate.certificateName !== "string" || !certificate.certificateName.trim()) {
      throw httpError(`Certificate name is required at position ${index + 1}.`, 400);
    }

    if (
      typeof certificate.certificateType !== "string" ||
      !allowedCertificateTypes.includes(certificate.certificateType as DoctorCertificateType)
    ) {
      throw httpError(`Invalid certificate type at position ${index + 1}.`, 400);
    }

    return {
      certificateName: certificate.certificateName.trim(),
      certificateType: certificate.certificateType as DoctorCertificateType,
    };
  });
}

// -----------------------------------------------------
// BUILD CERTIFICATE DOCUMENTS
// -----------------------------------------------------

function buildCertificates(
  files: Express.Multer.File[],
  metadata: CertificateMetadata[],
): IDoctorCertificate[] {
  return files.map((file, index) => ({
    certificateName: metadata[index].certificateName,
    certificateType: metadata[index].certificateType,
    fileName: file.originalname,
    filePath: path.relative(process.cwd(), file.path).split(path.sep).join("/"),
    mimeType: file.mimetype as DoctorCertificateMimeType,
    fileSize: file.size,
    uploadedAt: new Date(),
  }));
}

// -----------------------------------------------------
// GET HOSPITAL ID
// -----------------------------------------------------

async function getHospitalId(req: AuthRequest): Promise<string> {
  const authUser = getAuthUser(req);

  const userId = authUser.id!;
  const role = authUser.role!;
  const accountType = authUser.accountType!;

  // SUPER ADMIN
  // Uses the first active hospital as a temporary default.
  if (role === "SUPER_ADMIN" || accountType === "SUPER_ADMIN") {
    const hospital = await Hospital.findOne({
      status: "ACTIVE",
    })
      .sort({ createdAt: 1 })
      .select("_id");

    if (!hospital) {
      throw httpError("No active hospital found.", 404);
    }

    return hospital._id.toString();
  }

  // HOSPITAL ADMIN
  if (role === "HOSPITAL_ADMIN") {
    if (!authUser.hospitalId || !Types.ObjectId.isValid(authUser.hospitalId)) {
      throw httpError("Hospital ID missing from your account. Please login again.", 403);
    }

    const hospital = await Hospital.findById(authUser.hospitalId).select("_id");

    if (!hospital) {
      throw httpError("Hospital not found.", 404);
    }

    return hospital._id.toString();
  }

  // HOSPITAL OWNER
  if (role === "OWNER" || role === "HOSPITAL_OWNER") {
    if (!Types.ObjectId.isValid(userId)) {
      throw httpError("Invalid authenticated user.", 401);
    }

    const hospital = await Hospital.findOne({
      ownerId: new Types.ObjectId(userId),
      status: "ACTIVE",
    })
      .sort({ createdAt: 1 })
      .select("_id");

    if (!hospital) {
      throw httpError("Active hospital not found for this owner.", 404);
    }

    return hospital._id.toString();
  }

  throw httpError(`Access denied. Your role "${role || "UNKNOWN"}" cannot manage doctors.`, 403);
}

// -----------------------------------------------------
// CREATE DOCTOR
// POST /api/hospital/doctors
// -----------------------------------------------------

export async function createDoctor(req: AuthRequest, res: Response, next: NextFunction) {
  const uploadedFiles = getUploadedFiles(req);

  try {
    const profileImage = getProfileImage(req);
    const certificateFiles = getCertificateFiles(req);

    const body = normalizeMultipartBody(req.body as Record<string, unknown>);

    const metadata = parseCertificateMetadata(body.certificatesMetadata, certificateFiles);

    delete body.certificatesMetadata;

    const validation = validateCreateDoctor(body);

    if (!validation.valid) {
      await removeUploadedFiles(uploadedFiles);

      return res.status(400).json({
        success: false,
        message: "Validation failed.",
        errors: validation.errors,
      });
    }

    const hospitalId = await getHospitalId(req);

    const imagePath = profileImage
      ? path.relative(process.cwd(), profileImage.path).split(path.sep).join("/")
      : undefined;

    const certificates = buildCertificates(certificateFiles, metadata);

    const result = await createDoctorService(
      hospitalId,
      validation.value as any,
      imagePath,
      certificates,
    );

    return res.status(201).json({
      success: true,
      message: "Doctor and login account created successfully.",
      doctor: result.doctor,
      credentials: result.credentials,
    });
  } catch (error) {
    await removeUploadedFiles(uploadedFiles);
    return next(error);
  }
}

// -----------------------------------------------------
// GET DOCTORS
// GET /api/hospital/doctors
// -----------------------------------------------------

export async function getDoctors(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const status = typeof req.query.status === "string" ? req.query.status : undefined;

    const validStatuses = ["ACTIVE", "INACTIVE", "ON_LEAVE"];

    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid doctor status.",
      });
    }

    const hospitalId = await getHospitalId(req);

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 1000;

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 1000
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination values.",
      });
    }

    const departmentId =
      typeof req.query.departmentId === "string" ? req.query.departmentId : undefined;

    if (departmentId && !Types.ObjectId.isValid(departmentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid department ID.",
      });
    }

    const result = await getDoctorsService(hospitalId, {
      page,
      limit,
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      departmentId,
      status,
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

// -----------------------------------------------------
// GET DOCTOR BY ID
// GET /api/hospital/doctors/:id
// -----------------------------------------------------

export async function getDoctorById(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const hospitalId = await getHospitalId(req);

    const doctor = await getDoctorByIdService(hospitalId, req.params.id);

    return res.status(200).json({
      success: true,
      doctor,
    });
  } catch (error) {
    return next(error);
  }
}

// -----------------------------------------------------
// UPDATE DOCTOR
// PUT /api/hospital/doctors/:id
// -----------------------------------------------------

export async function updateDoctor(req: AuthRequest, res: Response, next: NextFunction) {
  const uploadedFiles = getUploadedFiles(req);

  try {
    const profileImage = getProfileImage(req);
    const certificateFiles = getCertificateFiles(req);

    const body = normalizeMultipartBody(req.body as Record<string, unknown>);

    const metadata = parseCertificateMetadata(body.certificatesMetadata, certificateFiles);

    delete body.certificatesMetadata;

    const validation: any = validateUpdateDoctor(body);

    if (!validation.valid) {
      await removeUploadedFiles(uploadedFiles);

      return res.status(400).json({
        success: false,
        message: "Validation failed.",
        errors: validation.errors,
      });
    }

    if (Object.keys(validation.value).length === 0 && uploadedFiles.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one field, image, or certificate is required for update.",
      });
    }

    const hospitalId = await getHospitalId(req);

    const imagePath = profileImage
      ? path.relative(process.cwd(), profileImage.path).split(path.sep).join("/")
      : undefined;

    let doctor: any = await updateDoctorService(
      hospitalId,
      req.params.id,
      validation.value,
      imagePath,
    );

    // Add new certificates without removing existing ones.
    if (certificateFiles.length > 0) {
      const certificates = buildCertificates(certificateFiles, metadata);

      doctor = await addDoctorCertificatesService(hospitalId, req.params.id, certificates);
    }

    return res.status(200).json({
      success: true,
      message: "Doctor updated successfully.",
      doctor,
    });
  } catch (error) {
    // Do not delete files here: a database operation may
    // already have succeeded before a later operation failed.
    return next(error);
  }
}

// -----------------------------------------------------
// DELETE CERTIFICATE
// DELETE /api/hospital/doctors/:id/certificates/:certificateId
// -----------------------------------------------------

export async function deleteDoctorCertificate(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const hospitalId = await getHospitalId(req);

    const doctor = await deleteDoctorCertificateService(
      hospitalId,
      req.params.id,
      req.params.certificateId,
    );

    return res.status(200).json({
      success: true,
      message: "Doctor certificate deleted successfully.",
      doctor,
    });
  } catch (error) {
    return next(error);
  }
}

// -----------------------------------------------------
// DELETE DOCTOR
// DELETE /api/hospital/doctors/:id
// Soft delete + deactivate login
// -----------------------------------------------------

export async function deleteDoctor(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const hospitalId = await getHospitalId(req);

    const result = await deleteDoctorService(hospitalId, req.params.id);

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}
