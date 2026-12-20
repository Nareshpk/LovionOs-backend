import type { Response, NextFunction } from "express";
import type { AuthRequest } from "../../middleware/auth.middleware";

import {
  createBed as createBedService,
  getBeds as getBedsService,
  getBedById as getBedByIdService,
  updateBed as updateBedService,
  deleteBed as deleteBedService,
} from "./bed.service";

import { validateCreateBed, validateUpdateBed, type BedInput } from "./bed.validation";

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function getUserId(req: AuthRequest): string {
  const userId = req.authUser?.id;

  if (!userId) {
    const error = new Error("Unauthorized: user not found.") as Error & { statusCode?: number };

    error.statusCode = 401;
    throw error;
  }

  return userId;
}

function handleError(error: unknown, next: NextFunction): void {
  next(error);
}

function getPositiveNumber(value: unknown, defaultValue: number): number {
  const parsed = Number(value);

  return Number.isInteger(parsed) && parsed > 0 ? parsed : defaultValue;
}

function getQueryString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

// --------------------------------------------------
// Constants
// --------------------------------------------------

const VALID_STATUSES = ["AVAILABLE", "OCCUPIED", "RESERVED", "MAINTENANCE"];

const VALID_BED_TYPES = [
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

// --------------------------------------------------
// Create Bed
// --------------------------------------------------

export async function createBed(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const validation = validateCreateBed(req.body);

    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: "Validation failed.",
        errors: validation.errors,
      });
    }

    // roomId is included in the validated payload.
    const input = validation.value as BedInput & {
      roomId: string;
    };

    const bed = await createBedService(getUserId(req), input);

    return res.status(201).json({
      success: true,
      message: "Bed created successfully.",
      bed,
    });
  } catch (error) {
    handleError(error, next);
  }
}

// --------------------------------------------------
// Get All Beds
// --------------------------------------------------

export async function getBeds(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const status = getQueryString(req.query.status);
    const bedType = getQueryString(req.query.bedType);

    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid bed status.",
      });
    }

    if (bedType && !VALID_BED_TYPES.includes(bedType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid bed type.",
      });
    }

    const result = await getBedsService(getUserId(req), {
      page: getPositiveNumber(req.query.page, 1),

      limit: Math.min(getPositiveNumber(req.query.limit, 10), 100),

      search: getQueryString(req.query.search),

      wardId: getQueryString(req.query.wardId),

      // NEW: Filter by Room ID
      roomId: getQueryString(req.query.roomId),

      // Existing Room Number filter
      roomNumber: getQueryString(req.query.roomNumber),

      bedType,
      status,
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    handleError(error, next);
  }
}

// --------------------------------------------------
// Get Bed By ID
// --------------------------------------------------

export async function getBedById(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const bed = await getBedByIdService(getUserId(req), req.params.id);

    return res.status(200).json({
      success: true,
      bed,
    });
  } catch (error) {
    handleError(error, next);
  }
}

// --------------------------------------------------
// Update Bed
// --------------------------------------------------

export async function updateBed(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const validation = validateUpdateBed(req.body);

    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: "Validation failed.",
        errors: validation.errors,
      });
    }

    if (!validation.value || Object.keys(validation.value).length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one field is required for update.",
      });
    }

    // roomId is accepted in the update payload.
    const input = validation.value as Partial<BedInput & { roomId: string }>;

    const bed = await updateBedService(getUserId(req), req.params.id, input);

    return res.status(200).json({
      success: true,
      message: "Bed updated successfully.",
      bed,
    });
  } catch (error) {
    handleError(error, next);
  }
}

// --------------------------------------------------
// Delete Bed
// --------------------------------------------------

export async function deleteBed(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const result = await deleteBedService(getUserId(req), req.params.id);

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    handleError(error, next);
  }
}
