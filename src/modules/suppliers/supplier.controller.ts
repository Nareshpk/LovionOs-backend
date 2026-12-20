import { Response } from "express";
import { AuthRequest } from "../../middleware/auth.middleware";

import * as supplierService from "./supplier.service";

import {
  validateCreateSupplier,
  validateGetSuppliers,
  validateUpdateSupplier,
} from "./supplier.validation";

// CREATE SUPPLIER
export const createSupplier = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const errors = validateCreateSupplier(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    const supplier = await supplierService.createSupplier(ownerId, req.body);

    return res.status(201).json({
      success: true,
      message: "Supplier created successfully",
      supplier,
    });
  } catch (error: any) {
    if (error.message === "SUPPLIER_PHONE_EXISTS" || error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Supplier with this phone number already exists",
      });
    }

    console.error("Create Supplier Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create supplier",
    });
  }
};

// GET ALL SUPPLIERS
export const getSuppliers = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const errors = validateGetSuppliers(req.query);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    const result = await supplierService.getSuppliers(ownerId, {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: String(req.query.search || ""),
      status: String(req.query.status || ""),
    });

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("Get Suppliers Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch suppliers",
    });
  }
};

// GET SUPPLIER BY ID
export const getSupplierById = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const supplier = await supplierService.getSupplierById(ownerId, req.params.id);

    if (!supplier) {
      return res.status(404).json({
        success: false,
        message: "Supplier not found",
      });
    }

    return res.status(200).json({
      success: true,
      supplier,
    });
  } catch (error: any) {
    if (error.message === "Invalid supplier ID") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    console.error("Get Supplier Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch supplier",
    });
  }
};

// UPDATE SUPPLIER
export const updateSupplier = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const errors = validateUpdateSupplier(req.body);

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    const supplier = await supplierService.updateSupplier(ownerId, req.params.id, req.body);

    if (!supplier) {
      return res.status(404).json({
        success: false,
        message: "Supplier not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Supplier updated successfully",
      supplier,
    });
  } catch (error: any) {
    if (error.message === "Invalid supplier ID") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    if (error.message === "SUPPLIER_PHONE_EXISTS" || error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Another supplier already uses this phone number",
      });
    }

    console.error("Update Supplier Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update supplier",
    });
  }
};

// DELETE SUPPLIER
export const deleteSupplier = async (req: AuthRequest, res: Response) => {
  try {
    const ownerId = req.authUser?.id;

    if (!ownerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const supplier = await supplierService.deleteSupplier(ownerId, req.params.id);

    if (!supplier) {
      return res.status(404).json({
        success: false,
        message: "Supplier not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Supplier deleted successfully",
    });
  } catch (error: any) {
    if (error.message === "Invalid supplier ID") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    console.error("Delete Supplier Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete supplier",
    });
  }
};
