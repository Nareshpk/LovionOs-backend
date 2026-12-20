import { Response } from "express";
import { AuthRequest } from "../../middleware/auth.middleware";

import * as customerService from "./customer.service";

import {
  validateCreateCustomer,
  validateUpdateCustomer,
  validateGetCustomers,
} from "./customer.validation";

const handleError = (res: Response, error: any) => {
  const message = error?.message || "Something went wrong";

  if (message === "INVALID_CUSTOMER_ID") {
    return res.status(400).json({
      success: false,
      message: "Invalid customer ID",
    });
  }

  if (message === "CUSTOMER_NOT_FOUND") {
    return res.status(404).json({
      success: false,
      message: "Customer not found",
    });
  }

  if (message === "CUSTOMER_PHONE_EXISTS" || error?.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "A customer with this phone number already exists",
    });
  }

  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};

// CREATE CUSTOMER
export const createCustomer = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const errors = validateCreateCustomer(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    const customer = await customerService.createCustomer(ownerId, req.body);

    return res.status(201).json({
      success: true,
      message: "Customer created successfully",
      customer,
    });
  } catch (error: any) {
    return handleError(res, error);
  }
};

// GET ALL CUSTOMERS
export const getCustomers = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const errors = validateGetCustomers(req.query);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    const result = await customerService.getCustomers(ownerId, req.query as any);

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error: any) {
    return handleError(res, error);
  }
};

// GET CUSTOMER BY ID
export const getCustomerById = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const customer = await customerService.getCustomerById(ownerId, req.params.id);

    return res.status(200).json({
      success: true,
      customer,
    });
  } catch (error: any) {
    return handleError(res, error);
  }
};

// UPDATE CUSTOMER
export const updateCustomer = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const errors = validateUpdateCustomer(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    const customer = await customerService.updateCustomer(ownerId, req.params.id, req.body);

    return res.status(200).json({
      success: true,
      message: "Customer updated successfully",
      customer,
    });
  } catch (error: any) {
    return handleError(res, error);
  }
};

// DELETE CUSTOMER
export const deleteCustomer = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    await customerService.deleteCustomer(ownerId, req.params.id);

    return res.status(200).json({
      success: true,
      message: "Customer deleted successfully",
    });
  } catch (error: any) {
    return handleError(res, error);
  }
};
