import { Response, NextFunction } from "express";

import { AuthRequest } from "../../middleware/auth.middleware";

import * as WardService from "./ward.service";

import { validateCreateWard, validateUpdateWard } from "./ward.validation";

// GET AUTHENTICATED USER ID
const getUserId = (req: AuthRequest): string => {
  const userId = req.authUser?.id;

  if (!userId) {
    throw new Error("Authenticated user ID not found");
  }

  return userId;
};

// ==========================================
// CREATE WARD
// ==========================================
export const createWard = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const errors = validateCreateWard(req.body);

    if (errors.length > 0) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
      return;
    }

    const userId = getUserId(req);

    const ward = await WardService.createWard(userId, req.body);

    res.status(201).json({
      success: true,
      message: "Ward created successfully",
      ward,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// GET ALL WARDS
// ==========================================
export const getWards = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const status = req.query.status?.toString();
    const wardType = req.query.wardType?.toString();

    if (status && !["ACTIVE", "INACTIVE"].includes(status)) {
      res.status(400).json({
        success: false,
        message: "Invalid ward status",
      });
      return;
    }

    const result = await WardService.getWards(userId, {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: req.query.search?.toString(),
      wardType,
      departmentId: req.query.departmentId?.toString(),
      status,
    });

    res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// GET SINGLE WARD
// ==========================================
export const getWardById = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const ward = await WardService.getWardById(userId, req.params.id);

    if (!ward) {
      res.status(404).json({
        success: false,
        message: "Ward not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      ward,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// UPDATE WARD
// ==========================================
export const updateWard = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const errors = validateUpdateWard(req.body);

    if (errors.length > 0) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
      return;
    }

    const userId = getUserId(req);

    const ward = await WardService.updateWard(userId, req.params.id, req.body);

    if (!ward) {
      res.status(404).json({
        success: false,
        message: "Ward not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Ward updated successfully",
      ward,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// DELETE / DEACTIVATE WARD
// ==========================================
export const deleteWard = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const ward = await WardService.deleteWard(userId, req.params.id);

    if (!ward) {
      res.status(404).json({
        success: false,
        message: "Ward not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Ward deactivated successfully",
      ward,
    });
  } catch (error) {
    next(error);
  }
};
