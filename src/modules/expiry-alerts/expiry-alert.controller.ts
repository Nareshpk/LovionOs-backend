import { Response } from "express";
import { AuthRequest } from "../../middleware/auth.middleware";

import {
  validateCreateExpiryAlert,
  validateUpdateExpiryAlert,
  validateGetExpiryAlerts,
} from "./expiry-alert.validation";

import {
  createExpiryAlert,
  getExpiryAlerts,
  getExpiryAlertById,
  updateExpiryAlert,
  deleteExpiryAlert,
  getExpiryAlertSummary,
  generateExpiryAlerts,
} from "./expiry-alert.service";

const getOwnerId = (req: AuthRequest): string | null => {
  return req.authUser?.id || null;
};

const handleError = (res: Response, error: any) => {
  const message = error?.message || "Something went wrong";

  const badRequestErrors = [
    "INVALID_INVENTORY_ID",
    "INVALID_EXPIRY_ALERT_ID",
    "INVENTORY_EXPIRY_DATE_REQUIRED",
    "INVENTORY_NOT_WITHIN_ALERT_PERIOD",
  ];

  if (badRequestErrors.includes(message)) {
    return res.status(400).json({
      success: false,
      message,
    });
  }

  if (message === "INVENTORY_NOT_FOUND" || message === "EXPIRY_ALERT_NOT_FOUND") {
    return res.status(404).json({
      success: false,
      message,
    });
  }

  if (message === "DUPLICATE_EXPIRY_ALERT") {
    return res.status(409).json({
      success: false,
      message: "An expiry alert already exists for this inventory batch",
    });
  }

  console.error("Expiry Alert Error:", error);

  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};

// CREATE ALERT
export const createExpiryAlertHandler = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = getOwnerId(req);

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const errors = validateCreateExpiryAlert(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    const alert = await createExpiryAlert(ownerId, req.body);

    return res.status(201).json({
      success: true,
      message: "Expiry alert created successfully",
      alert,
    });
  } catch (error: any) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An expiry alert already exists for this inventory batch",
      });
    }

    return handleError(res, error);
  }
};
// GET ALL ALERTS
export const getExpiryAlertsHandler = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = getOwnerId(req);

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const errors = validateGetExpiryAlerts(req.query);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    const result = await getExpiryAlerts(ownerId, {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: String(req.query.search || ""),
      status: req.query.status as any,
      alertLevel: req.query.alertLevel as any,
      fromDate: req.query.fromDate as string,
      toDate: req.query.toDate as string,
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// GET SINGLE ALERT
export const getExpiryAlertByIdHandler = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = getOwnerId(req);

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const alert = await getExpiryAlertById(ownerId, req.params.id);

    return res.status(200).json({
      success: true,
      alert,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// UPDATE ALERT
export const updateExpiryAlertHandler = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = getOwnerId(req);

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const errors = validateUpdateExpiryAlert(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    const alert = await updateExpiryAlert(ownerId, req.params.id, req.body);

    return res.status(200).json({
      success: true,
      message: "Expiry alert updated successfully",
      alert,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// DELETE ALERT
export const deleteExpiryAlertHandler = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = getOwnerId(req);

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    await deleteExpiryAlert(ownerId, req.params.id);

    return res.status(200).json({
      success: true,
      message: "Expiry alert deleted successfully",
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// GET DASHBOARD SUMMARY
export const getExpiryAlertSummaryHandler = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = getOwnerId(req);

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const summary = await getExpiryAlertSummary(ownerId);

    return res.status(200).json({
      success: true,
      summary,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// GENERATE ALERTS FROM INVENTORY
export const generateExpiryAlertsHandler = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = getOwnerId(req);

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const result = await generateExpiryAlerts(ownerId);

    return res.status(200).json({
      success: true,
      message: "Expiry alerts generated successfully",
      result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};
