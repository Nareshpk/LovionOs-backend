import { Response, NextFunction } from "express";

import { AuthRequest } from "../../middleware/auth.middleware";

import * as HospitalService from "./hospital.service";

import { validateCreateHospital, validateUpdateHospital } from "./hospital.validation";

// Get authenticated user ID from JWT middleware
const getUserId = (req: AuthRequest): string => {
  const userId = req.authUser?.id;

  if (!userId) {
    throw new Error("Authenticated user ID not found");
  }

  return userId;
};

// ==========================================
// CREATE HOSPITAL
// ==========================================
export const createHospital = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const errors = validateCreateHospital(req.body);

    if (errors.length > 0) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
      return;
    }

    const userId = getUserId(req);

    const hospital = await HospitalService.createHospital(userId, req.body);

    res.status(201).json({
      success: true,
      message: "Hospital created successfully",
      hospital,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// GET ALL HOSPITALS
// ==========================================
export const getHospitals = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const result = await HospitalService.getHospitals(userId, {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: req.query.search?.toString(),
      hospitalType: req.query.hospitalType?.toString(),
      status: req.query.status?.toString(),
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
// GET SINGLE HOSPITAL
// ==========================================
export const getHospitalById = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const hospital = await HospitalService.getHospitalById(userId, req.params.id);

    if (!hospital) {
      res.status(404).json({
        success: false,
        message: "Hospital not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      hospital,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// UPDATE HOSPITAL
// ==========================================
export const updateHospital = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const errors = validateUpdateHospital(req.body);

    if (errors.length > 0) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
      return;
    }

    const userId = getUserId(req);

    const hospital = await HospitalService.updateHospital(userId, req.params.id, req.body);

    if (!hospital) {
      res.status(404).json({
        success: false,
        message: "Hospital not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Hospital updated successfully",
      hospital,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// DELETE / DEACTIVATE HOSPITAL
// ==========================================
export const deleteHospital = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const hospital = await HospitalService.deleteHospital(userId, req.params.id);

    if (!hospital) {
      res.status(404).json({
        success: false,
        message: "Hospital not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Hospital deactivated successfully",
      hospital,
    });
  } catch (error) {
    next(error);
  }
};
