import type { Response, NextFunction } from "express";
import { Types } from "mongoose";

import type { AuthRequest } from "../../middleware/auth.middleware";
import Hospital from "../hospitals/hospital.model";

import {
  createNurse as createNurseService,
  getNurses as getNursesService,
  getNurseById as getNurseByIdService,
  updateNurse as updateNurseService,
  deactivateNurse as deactivateNurseService,
  type NurseUploadOptions,
} from "./nurse.service";

import { validateCreateNurse, validateUpdateNurse } from "./nurse.validation";

import type { NurseInput } from "./nurse.validation";
import type { NurseCertificateType } from "./nurse.model";

import { removeNurseUploadedFiles } from "./nurse.upload";

// -----------------------------------------------------
// Types
// -----------------------------------------------------

type AuthUserDetails = {
  id?: string;
  sub?: string;
  role?: string;
  accountType?: string;
  hospitalId?: string;
};

type UploadedFiles = Record<string, Express.Multer.File[]>;

type CertificateMetadata = {
  certificateName: string;
  certificateType: NurseCertificateType;
};

// -----------------------------------------------------
// Error Helper
// -----------------------------------------------------

function httpError(message: string, statusCode = 400): Error {
  const error = new Error(message) as Error & {
    statusCode?: number;
  };

  error.statusCode = statusCode;

  return error;
}

// -----------------------------------------------------
// Auth User
// -----------------------------------------------------

function getAuthUser(req: AuthRequest): AuthUserDetails {
  return (
    (
      req as AuthRequest & {
        authUser?: AuthUserDetails;
      }
    ).authUser || {}
  );
}

function getUserId(req: AuthRequest): string {
  const user = getAuthUser(req);
  const userId = user.id || user.sub;

  if (!userId || !Types.ObjectId.isValid(userId)) {
    throw httpError("Unauthorized: invalid user.", 401);
  }

  return userId;
}

// -----------------------------------------------------
// Resolve Hospital ID
// -----------------------------------------------------

async function getHospitalId(req: AuthRequest): Promise<string> {
  const user = getAuthUser(req);

  const role = String(user.role || "")
    .trim()
    .toUpperCase();

  const accountType = String(user.accountType || "")
    .trim()
    .toUpperCase();

  const userId = getUserId(req);

  // SUPER ADMIN
  // Temporary behavior: first ACTIVE hospital.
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

  // HOSPITAL USERS
  if (["HOSPITAL_ADMIN", "DOCTOR", "NURSE"].includes(role)) {
    if (!user.hospitalId || !Types.ObjectId.isValid(user.hospitalId)) {
      throw httpError("Hospital ID not found in authenticated user.", 403);
    }

    const hospital = await Hospital.findById(user.hospitalId).select("_id");

    if (!hospital) {
      throw httpError("Hospital not found.", 404);
    }

    return hospital._id.toString();
  }

  // HOSPITAL OWNER
  if (role === "OWNER" || role === "HOSPITAL_OWNER") {
    const hospital = await Hospital.findOne({
      ownerId: new Types.ObjectId(userId),
    }).select("_id");

    if (!hospital) {
      throw httpError("Hospital profile not found for this user.", 404);
    }

    return hospital._id.toString();
  }

  throw httpError("You are not allowed to access this resource.", 403);
}

// -----------------------------------------------------
// Multipart Body Parser
// -----------------------------------------------------

function parseMultipartBody(body: Record<string, unknown> = {}): Record<string, unknown> {
  const parsed: any = {
    ...body,
  };

  // Qualification may arrive as JSON string.
  if (typeof parsed.qualification === "string") {
    try {
      const value: unknown = JSON.parse(parsed.qualification);

      if (Array.isArray(value)) {
        parsed.qualification = value;
      } else {
        parsed.qualification = parsed.qualification
          .split(",")
          .map((item: any) => item.trim())
          .filter(Boolean);
      }
    } catch {
      parsed.qualification = parsed.qualification
        .split(",")
        .map((item: any) => item.trim())
        .filter(Boolean);
    }
  }

  return parsed;
}

// -----------------------------------------------------
// Multer Uploaded Files
// -----------------------------------------------------

function getUploadedFiles(req: AuthRequest): Express.Multer.File[] {
  const files = (
    req as AuthRequest & {
      files?: UploadedFiles | Express.Multer.File[];
    }
  ).files;

  if (!files) {
    return [];
  }

  if (Array.isArray(files)) {
    return files;
  }

  return Object.values(files).flat();
}

// -----------------------------------------------------
// Certificate Types
// -----------------------------------------------------

const allowedCertificateTypes: NurseCertificateType[] = [
  "NURSING_CERTIFICATE",
  "REGISTRATION_CERTIFICATE",
  "EXPERIENCE_CERTIFICATE",
  "EDUCATION_CERTIFICATE",
  "OTHER",
];

// -----------------------------------------------------
// Certificate Metadata Parser
// -----------------------------------------------------

function parseCertificateMetadata(
  rawMetadata: unknown,
  certificateFiles: Express.Multer.File[],
): CertificateMetadata[] {
  // No files uploaded.
  if (certificateFiles.length === 0) {
    if (rawMetadata === undefined || rawMetadata === null || rawMetadata === "") {
      return [];
    }

    let emptyMetadata: unknown;

    try {
      emptyMetadata = typeof rawMetadata === "string" ? JSON.parse(rawMetadata) : rawMetadata;
    } catch {
      throw httpError("certificatesMetadata must be valid JSON.");
    }

    if (!Array.isArray(emptyMetadata) || emptyMetadata.length !== 0) {
      throw httpError("Certificate metadata was provided without certificate files.");
    }

    return [];
  }

  if (typeof rawMetadata !== "string") {
    throw httpError("certificatesMetadata is required when uploading certificates.");
  }

  let metadata: unknown;

  try {
    metadata = JSON.parse(rawMetadata);
  } catch {
    throw httpError("certificatesMetadata must be valid JSON.");
  }

  if (!Array.isArray(metadata)) {
    throw httpError("certificatesMetadata must be an array.");
  }

  if (metadata.length !== certificateFiles.length) {
    throw httpError("Each certificate file must have matching certificate metadata.");
  }

  return metadata.map((item: unknown, index: number): CertificateMetadata => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw httpError(`Invalid certificate metadata at position ${index + 1}.`);
    }

    const certificate = item as Record<string, unknown>;

    if (typeof certificate.certificateName !== "string" || !certificate.certificateName.trim()) {
      throw httpError(`Certificate name is required at position ${index + 1}.`);
    }

    if (
      typeof certificate.certificateType !== "string" ||
      !allowedCertificateTypes.includes(certificate.certificateType as NurseCertificateType)
    ) {
      throw httpError(`Invalid certificate type at position ${index + 1}.`);
    }

    return {
      certificateName: certificate.certificateName.trim(),

      certificateType: certificate.certificateType as NurseCertificateType,
    };
  });
}

// -----------------------------------------------------
// Upload Options
// -----------------------------------------------------

function getUploadOptions(req: AuthRequest, rawMetadata: unknown): NurseUploadOptions {
  const files =
    (
      req as AuthRequest & {
        files?: UploadedFiles;
      }
    ).files || {};

  const profileImage = files.profileImage?.[0] || null;

  const certificateFiles = files.certificates || [];

  const metadata = parseCertificateMetadata(rawMetadata, certificateFiles);

  const certificates = certificateFiles.map((file, index) => ({
    certificateName: metadata[index].certificateName,

    certificateType: metadata[index].certificateType,

    file,
  }));

  return {
    profileImage,
    certificates,
  };
}

// -----------------------------------------------------
// CREATE NURSE
// -----------------------------------------------------

export async function createNurse(req: AuthRequest, res: Response, next: NextFunction) {
  const uploadedFiles = getUploadedFiles(req);

  try {
    const body = parseMultipartBody(req.body as Record<string, unknown>);

    // Extract upload metadata.
    const rawMetadata = body.certificatesMetadata;

    // IMPORTANT:
    // Remove metadata before Nurse validation.
    delete body.certificatesMetadata;

    // Validate certificate files and metadata.
    const uploads = getUploadOptions(req, rawMetadata);

    // Validate Nurse fields only.
    const validation = validateCreateNurse(body);

    if (!validation.valid) {
      await removeNurseUploadedFiles(uploadedFiles);

      return res.status(400).json({
        success: false,
        message: "Validation failed.",
        errors: validation.errors,
      });
    }

    const hospitalId = await getHospitalId(req);

    const result = await createNurseService(hospitalId, validation.value as NurseInput, uploads);

    return res.status(201).json({
      success: true,
      message: "Nurse and login account created successfully.",
      nurse: result.nurse,
      credentials: result.credentials,
    });
  } catch (error) {
    await removeNurseUploadedFiles(uploadedFiles);

    return next(error);
  }
}

// -----------------------------------------------------
// GET NURSES
// -----------------------------------------------------

export async function getNurses(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const status = typeof req.query.status === "string" ? req.query.status : undefined;

    const gender = typeof req.query.gender === "string" ? req.query.gender : undefined;

    const shift = typeof req.query.shift === "string" ? req.query.shift : undefined;

    const statuses = ["ACTIVE", "INACTIVE", "ON_LEAVE"];

    const genders = ["MALE", "FEMALE", "OTHER"];

    const shifts = ["MORNING", "EVENING", "NIGHT", "ROTATIONAL"];

    if (status && !statuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid nurse status.",
      });
    }

    if (gender && !genders.includes(gender)) {
      return res.status(400).json({
        success: false,
        message: "Invalid nurse gender.",
      });
    }

    if (shift && !shifts.includes(shift)) {
      return res.status(400).json({
        success: false,
        message: "Invalid nurse shift.",
      });
    }

    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 10);

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination values.",
      });
    }

    const departmentId =
      typeof req.query.departmentId === "string" ? req.query.departmentId : undefined;

    const wardId = typeof req.query.wardId === "string" ? req.query.wardId : undefined;

    if (departmentId && !Types.ObjectId.isValid(departmentId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid department ID.",
      });
    }

    if (wardId && !Types.ObjectId.isValid(wardId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid ward ID.",
      });
    }

    const hospitalId = await getHospitalId(req);

    const result = await getNursesService(hospitalId, {
      page,
      limit,

      search: typeof req.query.search === "string" ? req.query.search : undefined,

      status,
      gender,
      shift,
      departmentId,
      wardId,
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
// GET NURSE BY ID
// -----------------------------------------------------

export async function getNurseById(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const hospitalId = await getHospitalId(req);

    const nurse = await getNurseByIdService(hospitalId, req.params.id);

    return res.status(200).json({
      success: true,
      nurse,
    });
  } catch (error) {
    return next(error);
  }
}

// -----------------------------------------------------
// UPDATE NURSE
// -----------------------------------------------------

export async function updateNurse(req: AuthRequest, res: Response, next: NextFunction) {
  const uploadedFiles = getUploadedFiles(req);

  try {
    const body = parseMultipartBody(req.body as Record<string, unknown>);

    // Extract upload metadata.
    const rawMetadata = body.certificatesMetadata;

    // IMPORTANT:
    // Remove metadata before validation.
    delete body.certificatesMetadata;

    const uploads = getUploadOptions(req, rawMetadata);

    const validation = validateUpdateNurse(body);

    if (!validation.valid) {
      await removeNurseUploadedFiles(uploadedFiles);

      return res.status(400).json({
        success: false,
        message: "Validation failed.",
        errors: validation.errors,
      });
    }

    if (
      !Object.keys(validation.value).length &&
      !uploads.profileImage &&
      !uploads.certificates?.length
    ) {
      return res.status(400).json({
        success: false,
        message: "At least one field or file is required for update.",
      });
    }

    const hospitalId = await getHospitalId(req);

    const nurse = await updateNurseService(hospitalId, req.params.id, validation.value, uploads);

    return res.status(200).json({
      success: true,
      message: "Nurse updated successfully.",
      nurse,
    });
  } catch (error) {
    await removeNurseUploadedFiles(uploadedFiles);

    return next(error);
  }
}

// -----------------------------------------------------
// DEACTIVATE NURSE
// -----------------------------------------------------

export async function deactivateNurse(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const hospitalId = await getHospitalId(req);

    const result = await deactivateNurseService(hospitalId, req.params.id);

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}
