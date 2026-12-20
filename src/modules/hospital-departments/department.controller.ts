import { Response, NextFunction } from "express";

import { AuthRequest } from "../../middleware/auth.middleware";

import * as DepartmentService from "./department.service";

import { validateCreateDepartment, validateUpdateDepartment } from "./department.validation";

// GET AUTHENTICATED USER ID
const getUserId = (req: AuthRequest): string => {
  const userId = req.authUser?.id;

  if (!userId) {
    throw new Error("Authenticated user ID not found");
  }

  return userId;
};

// ==========================================
// CREATE DEPARTMENT
// ==========================================
export const createDepartment = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const errors = validateCreateDepartment(req.body);

    if (errors.length > 0) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
      return;
    }

    const userId = getUserId(req);

    const department = await DepartmentService.createDepartment(userId, req.body);

    res.status(201).json({
      success: true,
      message: "Department created successfully",
      department,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// GET ALL DEPARTMENTS
// ==========================================
export const getDepartments = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const status = req.query.status?.toString();
    const departmentType = req.query.departmentType?.toString();

    if (status && !["ACTIVE", "INACTIVE"].includes(status)) {
      res.status(400).json({
        success: false,
        message: "Invalid department status",
      });
      return;
    }

    const result = await DepartmentService.getDepartments(userId, {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: req.query.search?.toString(),
      departmentType,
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
// GET SINGLE DEPARTMENT
// ==========================================
export const getDepartmentById = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const department = await DepartmentService.getDepartmentById(userId, req.params.id);

    if (!department) {
      res.status(404).json({
        success: false,
        message: "Department not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      department,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// UPDATE DEPARTMENT
// ==========================================
export const updateDepartment = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const errors = validateUpdateDepartment(req.body);

    if (errors.length > 0) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
      return;
    }

    const userId = getUserId(req);

    const department = await DepartmentService.updateDepartment(userId, req.params.id, req.body);

    if (!department) {
      res.status(404).json({
        success: false,
        message: "Department not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Department updated successfully",
      department,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// DELETE / DEACTIVATE DEPARTMENT
// ==========================================
export const deleteDepartment = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const department = await DepartmentService.deleteDepartment(userId, req.params.id);

    if (!department) {
      res.status(404).json({
        success: false,
        message: "Department not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Department deactivated successfully",
      department,
    });
  } catch (error) {
    next(error);
  }
};
