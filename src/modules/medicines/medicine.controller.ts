import { Response, NextFunction } from "express";

import { AuthRequest } from "../../middleware/auth.middleware";

import * as MedicineService from "./medicine.service";

import { validateCreateMedicine, validateUpdateMedicine } from "./medicine.validation";

// Get authenticated user ID from JWT middleware
const getUserId = (req: AuthRequest): string => {
  const userId = req.authUser?.id;

  if (!userId) {
    throw new Error("Authenticated user ID not found");
  }

  return userId;
};

// ==========================================
// CREATE MEDICINE
// ==========================================
export const createMedicine = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const errors = validateCreateMedicine(req.body);

    if (errors.length > 0) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
      return;
    }

    const userId = getUserId(req);

    const medicine = await MedicineService.createMedicine(userId, req.body);

    res.status(201).json({
      success: true,
      message: "Medicine created successfully",
      medicine,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// GET ALL MEDICINES
// ==========================================
export const getMedicines = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const result = await MedicineService.getMedicines(userId, {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: req.query.search?.toString(),
      category: req.query.category?.toString(),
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
// GET SINGLE MEDICINE
// ==========================================
export const getMedicineById = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const medicine = await MedicineService.getMedicineById(userId, req.params.id);

    if (!medicine) {
      res.status(404).json({
        success: false,
        message: "Medicine not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      medicine,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// UPDATE MEDICINE
// ==========================================
export const updateMedicine = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const errors = validateUpdateMedicine(req.body);

    if (errors.length > 0) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
      return;
    }

    const userId = getUserId(req);

    const medicine = await MedicineService.updateMedicine(userId, req.params.id, req.body);

    if (!medicine) {
      res.status(404).json({
        success: false,
        message: "Medicine not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Medicine updated successfully",
      medicine,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// DELETE MEDICINE
// ==========================================
export const deleteMedicine = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const medicine = await MedicineService.deleteMedicine(userId, req.params.id);

    if (!medicine) {
      res.status(404).json({
        success: false,
        message: "Medicine not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Medicine deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};
