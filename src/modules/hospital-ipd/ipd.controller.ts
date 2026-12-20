import type { NextFunction, Request, Response } from "express";

import type { AuthRequest } from "../../middleware/auth.middleware";

import {
  createIPDAdmission,
  dischargeIPDAdmission,
  getAdmittedIPDPatients,
  getAdmittedPatients,
  getIPDAdmissions,
  getIPDBedTransfers,
  getIPDDashboardSummary,
  transferIPDBed,
} from "./ipd.service";

import {
  validateCreateIPDAdmission,
  validateDischargeIPD,
  validateTransferIPDBed,
} from "./ipd.validation";

// =====================================================
// ERROR HELPER
// =====================================================

function createHttpError(message: string, statusCode = 400): Error & { statusCode: number } {
  const error = new Error(message) as Error & {
    statusCode: number;
  };

  error.statusCode = statusCode;

  return error;
}

// =====================================================
// AUTH HELPER
// =====================================================

function getOwnerId(req: Request): string {
  const authReq = req as AuthRequest;
  const ownerId = authReq.authUser?.id;

  if (typeof ownerId !== "string" || !ownerId.trim()) {
    throw createHttpError("Unauthorized.", 401);
  }

  if (!/^[a-fA-F0-9]{24}$/.test(ownerId)) {
    throw createHttpError("Invalid authenticated user ID.", 400);
  }

  return ownerId;
}

// =====================================================
// PARAM HELPER
// =====================================================

function getAdmissionId(req: Request): string {
  const id: unknown = req.params.id;

  if (typeof id !== "string" || !/^[a-fA-F0-9]{24}$/.test(id)) {
    throw createHttpError("Invalid admissionId.", 400);
  }

  return id;
}

// =====================================================
// QUERY HELPERS
// =====================================================

function getQueryString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function getQueryNumber(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : fallback;
}

// =====================================================
// VALIDATION RESPONSE HELPER
// =====================================================

function sendValidationError(res: Response, errors: string[]) {
  return res.status(400).json({
    success: false,
    message: "Validation failed.",
    errors,
  });
}

// =====================================================
// CREATE IPD ADMISSION
// POST /api/hospital/ipd
//
// Supports:
// 1. Normal IPD admission
// 2. Emergency IPD admission
//
// Emergency admission body includes:
// emergencyRequestId
// =====================================================

export async function createAdmissionController(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = getOwnerId(req);

    const validation = validateCreateIPDAdmission(req.body);

    if (!validation.valid || !validation.value) {
      return sendValidationError(res, validation.errors);
    }

    const admission = await createIPDAdmission(ownerId, validation.value);

    return res.status(201).json({
      success: true,
      message: "Patient admitted successfully.",
      data: admission,
    });
  } catch (error) {
    return next(error);
  }
}

// =====================================================
// GET ALL IPD ADMISSIONS
// GET /api/hospital/ipd
// =====================================================

export async function getAdmissionsController(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = getOwnerId(req);

    const result = await getIPDAdmissions(ownerId, {
      page: getQueryNumber(req.query.page, 1),

      limit: getQueryNumber(req.query.limit, 10),

      search: getQueryString(req.query.search),

      status: getQueryString(req.query.status) || undefined,

      admissionType: getQueryString(req.query.admissionType) || undefined,

      fromDate: getQueryString(req.query.fromDate) || undefined,

      toDate: getQueryString(req.query.toDate) || undefined,
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return next(error);
  }
}

// =====================================================
// GET IPD ADMISSION BY ID
// GET /api/hospital/ipd/:id
// =====================================================

export async function getAdmissionByIdController(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = getOwnerId(req);
    const admission = await getAdmittedIPDPatients(ownerId);

    return res.status(200).json({
      success: true,
      message: "IPD admission fetched successfully.",
      data: admission,
    });
  } catch (error) {
    return next(error);
  }
}

// =====================================================
// TRANSFER IPD BED
// PATCH /api/hospital/ipd/:id/transfer-bed
// =====================================================

export async function transferBedController(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = getOwnerId(req);
    const admissionId = getAdmissionId(req);

    const validation = validateTransferIPDBed(req.body);

    if (!validation.valid || !validation.value) {
      return sendValidationError(res, validation.errors);
    }

    const admission = await transferIPDBed(ownerId, admissionId, validation.value);

    return res.status(200).json({
      success: true,
      message: "Patient bed transferred successfully.",
      data: admission,
    });
  } catch (error) {
    return next(error);
  }
}

// =====================================================
// DISCHARGE IPD ADMISSION
// POST /api/hospital/ipd/:id/discharge
// =====================================================

export async function dischargeAdmissionController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const ownerId = getOwnerId(req);
    const admissionId = getAdmissionId(req);

    const validation = validateDischargeIPD(req.body);

    if (!validation.valid || !validation.value) {
      return sendValidationError(res, validation.errors);
    }

    const admission = await dischargeIPDAdmission(ownerId, admissionId, validation.value);

    return res.status(200).json({
      success: true,
      message: "Patient discharged successfully.",
      data: admission,
    });
  } catch (error) {
    return next(error);
  }
}

// =====================================================
// GET IPD BED TRANSFER HISTORY
// GET /api/hospital/ipd/:id/transfers
// =====================================================

export async function getBedTransfersController(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = getOwnerId(req);
    const admissionId = getAdmissionId(req);

    const transfers = await getIPDBedTransfers(ownerId, admissionId);

    return res.status(200).json({
      success: true,
      message: "Bed transfer history fetched successfully.",
      data: transfers,
    });
  } catch (error) {
    return next(error);
  }
}

// =====================================================
// IPD DASHBOARD
// GET /api/hospital/ipd/dashboard
// =====================================================

export async function getIPDDashboardController(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = getOwnerId(req);

    const summary = await getIPDDashboardSummary(ownerId);

    return res.status(200).json({
      success: true,
      message: "IPD dashboard fetched successfully.",
      data: summary,
    });
  } catch (error) {
    return next(error);
  }
}

export const getAdmittedPatientsController = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const patients = await getAdmittedPatients(ownerId);

    return res.status(200).json({
      success: true,
      message: "Admitted patients fetched successfully",
      patients,
    });
  } catch (error) {
    console.error("Get Admitted Patients Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch admitted patients",
    });
  }
};
