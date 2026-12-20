import { Response, NextFunction } from "express";

import { AuthRequest } from "../../middleware/auth.middleware";

import * as PurchaseService from "./purchase.service";

import { validateCreatePurchase, validateUpdatePurchase } from "./purchase.validation";

const getUserId = (req: AuthRequest): string => {
  const userId = req.authUser?.id;

  if (!userId) {
    throw new Error("Authenticated user ID not found");
  }

  return userId;
};

// CREATE PURCHASE
export const createPurchase = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const errors = validateCreatePurchase(req.body);

    if (errors.length > 0) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
      return;
    }

    const userId = getUserId(req);

    const purchase = await PurchaseService.createPurchase(userId, req.body);

    res.status(201).json({
      success: true,
      message: "Purchase created successfully",
      purchase,
    });
  } catch (error) {
    next(error);
  }
};

// GET ALL PURCHASES
export const getPurchases = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const result = await PurchaseService.getPurchases(userId, {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: req.query.search?.toString(),
      status: req.query.status?.toString(),
      paymentStatus: req.query.paymentStatus?.toString(),
    });

    res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

// GET SINGLE PURCHASE
export const getPurchaseById = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const purchase = await PurchaseService.getPurchaseById(userId, req.params.id);

    if (!purchase) {
      res.status(404).json({
        success: false,
        message: "Purchase not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      purchase,
    });
  } catch (error) {
    next(error);
  }
};

// UPDATE PURCHASE
export const updatePurchase = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const errors = validateUpdatePurchase(req.body);

    if (errors.length > 0) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
      return;
    }

    const userId = getUserId(req);

    const purchase = await PurchaseService.updatePurchase(userId, req.params.id, req.body);

    if (!purchase) {
      res.status(404).json({
        success: false,
        message: "Purchase not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Purchase updated successfully",
      purchase,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE PURCHASE
export const deletePurchase = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const purchase = await PurchaseService.deletePurchase(userId, req.params.id);

    if (!purchase) {
      res.status(404).json({
        success: false,
        message: "Purchase not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Purchase deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

// RECEIVE PURCHASE
export const receivePurchase = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const purchase = await PurchaseService.receivePurchase(userId, req.params.id);

    if (!purchase) {
      res.status(404).json({
        success: false,
        message: "Purchase not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Purchase received and inventory stock updated successfully",
      purchase,
    });
  } catch (error) {
    next(error);
  }
};
