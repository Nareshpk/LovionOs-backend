import { Request, Response } from "express";
import {
  createStockAdjustment,
  getStockMovementById,
  getStockMovements,
  getStockMovementSummary,
} from "./stock-movement.service";

import {
  parseStockMovementFilters,
  validateObjectId,
  validateStockAdjustment,
} from "./stock-movement.validation";

import { AuthRequest } from "../../middleware/auth.middleware";

const getOwnerId = (req: AuthRequest): string | null => {
  return req.authUser?.id || null;
};

const getUserId = (req: AuthRequest): string | undefined => {
  return req.authUser?.id;
};

const handleError = (res: Response, error: any) => {
  const message = error?.message || "Something went wrong";

  const statusMap: Record<string, number> = {
    INVENTORY_NOT_FOUND: 404,
    INSUFFICIENT_STOCK: 400,
    STOCK_CHANGED_RETRY: 409,
  };

  return res.status(statusMap[message] || 500).json({
    success: false,
    message:
      message === "INVENTORY_NOT_FOUND"
        ? "Inventory batch not found"
        : message === "INSUFFICIENT_STOCK"
          ? "Insufficient stock for this adjustment"
          : message === "STOCK_CHANGED_RETRY"
            ? "Stock changed during this operation. Please retry."
            : message,
  });
};

/**
 * GET /api/stock-movements
 */
export const getAllStockMovements = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = getOwnerId(req);

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const filters = parseStockMovementFilters(req.query);

    const result = await getStockMovements(ownerId, filters);

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/**
 * GET /api/stock-movements/summary
 */
export const getStockMovementsSummary = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = getOwnerId(req);

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const fromDate = req.query.fromDate ? new Date(String(req.query.fromDate)) : undefined;

    const toDate = req.query.toDate ? new Date(String(req.query.toDate)) : undefined;

    if (
      (fromDate && Number.isNaN(fromDate.getTime())) ||
      (toDate && Number.isNaN(toDate.getTime()))
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid date filter",
      });
    }

    const summary = await getStockMovementSummary(ownerId, fromDate, toDate);

    return res.status(200).json({
      success: true,
      summary,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/**
 * GET /api/stock-movements/:id
 */
export const getStockMovementDetails = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = getOwnerId(req);
    const { id } = req.params;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    if (!validateObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid stock movement ID",
      });
    }

    const movement = await getStockMovementById(ownerId, id);

    if (!movement) {
      return res.status(404).json({
        success: false,
        message: "Stock movement not found",
      });
    }

    return res.status(200).json({
      success: true,
      movement,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

/**
 * POST /api/stock-movements/adjustment
 */
export const createManualStockAdjustment = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = getOwnerId(req);

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const validation = validateStockAdjustment(req.body);

    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
      });
    }

    const result = await createStockAdjustment(ownerId, getUserId(req), req.body);

    return res.status(201).json({
      success: true,
      message: "Stock adjustment completed successfully",
      movement: result.movement,
      inventory: result.inventory,
    });
  } catch (error) {
    return handleError(res, error);
  }
};
