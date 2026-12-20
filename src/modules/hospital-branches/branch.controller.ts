import { Response, NextFunction } from "express";

import { AuthRequest } from "../../middleware/auth.middleware";

import * as BranchService from "./branch.service";

import { validateCreateBranch, validateUpdateBranch } from "./branch.validation";

// GET AUTHENTICATED USER ID
const getUserId = (req: AuthRequest): string => {
  const userId = req.authUser?.id;

  if (!userId) {
    throw new Error("Authenticated user ID not found");
  }

  return userId;
};

// ==========================================
// CREATE BRANCH
// ==========================================
export const createBranch = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const errors = validateCreateBranch(req.body);

    if (errors.length > 0) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
      return;
    }

    const userId = getUserId(req);

    const branch = await BranchService.createBranch(userId, req.body);

    res.status(201).json({
      success: true,
      message: "Branch created successfully",
      branch,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// GET ALL BRANCHES
// ==========================================
export const getBranches = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const status = req.query.status?.toString();

    if (status && !["ACTIVE", "INACTIVE"].includes(status)) {
      res.status(400).json({
        success: false,
        message: "Invalid branch status",
      });
      return;
    }

    const result = await BranchService.getBranches(userId, {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: req.query.search?.toString(),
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
// GET SINGLE BRANCH
// ==========================================
export const getBranchById = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const branch = await BranchService.getBranchById(userId, req.params.id);

    if (!branch) {
      res.status(404).json({
        success: false,
        message: "Branch not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      branch,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// UPDATE BRANCH
// ==========================================
export const updateBranch = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const errors = validateUpdateBranch(req.body);

    if (errors.length > 0) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
      return;
    }

    const userId = getUserId(req);

    const branch = await BranchService.updateBranch(userId, req.params.id, req.body);

    if (!branch) {
      res.status(404).json({
        success: false,
        message: "Branch not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Branch updated successfully",
      branch,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// DELETE / DEACTIVATE BRANCH
// ==========================================
export const deleteBranch = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const branch = await BranchService.deleteBranch(userId, req.params.id);

    if (!branch) {
      res.status(404).json({
        success: false,
        message: "Branch not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Branch deactivated successfully",
      branch,
    });
  } catch (error) {
    next(error);
  }
};
