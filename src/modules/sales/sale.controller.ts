import { Response } from "express";
import { AuthRequest } from "../../middleware/auth.middleware";
import * as saleService from "./sale.service";

import { validateCreateSale, validateUpdateSale, validateGetSales } from "./sale.validation";

const handleError = (res: Response, error: any) => {
  const message = error?.message || "Something went wrong";

  if (
    message === "INVALID_SALE_ID" ||
    message.startsWith("INVENTORY_NOT_FOUND:") ||
    message.startsWith("INSUFFICIENT_STOCK:") ||
    message.startsWith("EXPIRED_BATCH:") ||
    message.startsWith("INVALID_SELLING_PRICE:")
  ) {
    return res.status(400).json({
      success: false,
      message: message.replace(/^[A-Z_]+:/, "").replace(/_/g, " "),
    });
  }

  const statusMap: Record<string, number> = {
    SALE_NOT_FOUND: 404,
    SALE_ALREADY_CANCELLED: 400,
    CANCELLED_SALE_CANNOT_BE_UPDATED: 400,
    PAID_AMOUNT_EXCEEDS_TOTAL: 400,
  };

  return res.status(statusMap[message] || 500).json({
    success: false,
    message: statusMap[message] ? message.replace(/_/g, " ") : "Internal server error",
  });
};

// CREATE SALE
export const createSale = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const errors = validateCreateSale(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    const sale = await saleService.createSale(ownerId, req.body);

    return res.status(201).json({
      success: true,
      message: "Sale created successfully",
      sale,
    });
  } catch (error: any) {
    return handleError(res, error);
  }
};

// GET ALL SALES
export const getSales = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const errors = validateGetSales(req.query);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    const result = await saleService.getSales(ownerId, req.query as any);

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error: any) {
    return handleError(res, error);
  }
};

// GET SALE BY ID
export const getSaleById = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const sale = await saleService.getSaleById(ownerId, req.params.id);

    return res.status(200).json({
      success: true,
      sale,
    });
  } catch (error: any) {
    return handleError(res, error);
  }
};

// UPDATE SALE
export const updateSale = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const errors = validateUpdateSale(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    const sale = await saleService.updateSale(ownerId, req.params.id, req.body);

    return res.status(200).json({
      success: true,
      message: "Sale updated successfully",
      sale,
    });
  } catch (error: any) {
    return handleError(res, error);
  }
};

// CANCEL SALE
export const cancelSale = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const sale = await saleService.cancelSale(ownerId, req.params.id);

    return res.status(200).json({
      success: true,
      message: "Sale cancelled and stock restored successfully",
      sale,
    });
  } catch (error: any) {
    return handleError(res, error);
  }
};

// DELETE SALE
export const deleteSale = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    await saleService.deleteSale(ownerId, req.params.id);

    return res.status(200).json({
      success: true,
      message: "Sale deleted successfully",
    });
  } catch (error: any) {
    return handleError(res, error);
  }
};
