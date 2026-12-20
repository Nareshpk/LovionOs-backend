import { Response, NextFunction } from "express";

import { AuthRequest } from "../../middleware/auth.middleware";

import * as InventoryService from "./inventory.service";

import { validateCreateInventory, validateUpdateInventory } from "./inventory.validation";

const getUserId = (req: AuthRequest): string => {
  const userId = req.authUser?.id;

  if (!userId) {
    throw new Error("Authenticated user ID not found");
  }

  return userId;
};

// CREATE INVENTORY
export const createInventory = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const errors = validateCreateInventory(req.body);

    if (errors.length > 0) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
      return;
    }

    const userId = getUserId(req);

    const inventory = await InventoryService.createInventory(userId, req.body);

    res.status(201).json({
      success: true,
      message: "Inventory created successfully",
      inventory,
    });
  } catch (error) {
    next(error);
  }
};

// GET ALL INVENTORY
export const getInventory = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const result = await InventoryService.getInventory(userId, {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: req.query.search?.toString(),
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

// GET SINGLE INVENTORY
export const getInventoryById = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const inventory = await InventoryService.getInventoryById(userId, req.params.id);

    if (!inventory) {
      res.status(404).json({
        success: false,
        message: "Inventory not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      inventory,
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE INVENTORY
export const updateInventory = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const errors = validateUpdateInventory(req.body);

    if (errors.length > 0) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
      return;
    }

    const userId = getUserId(req);

    const inventory = await InventoryService.updateInventory(userId, req.params.id, req.body);

    if (!inventory) {
      res.status(404).json({
        success: false,
        message: "Inventory not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Inventory updated successfully",
      inventory,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE INVENTORY
export const deleteInventory = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const inventory = await InventoryService.deleteInventory(userId, req.params.id);

    if (!inventory) {
      res.status(404).json({
        success: false,
        message: "Inventory not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Inventory deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};
