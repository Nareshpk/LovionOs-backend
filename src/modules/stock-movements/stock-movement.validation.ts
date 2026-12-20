import mongoose from "mongoose";
import { STOCK_MOVEMENT_TYPES } from "./stock-movement.model";

export interface StockMovementFilters {
  page: number;
  limit: number;
  search?: string;
  movementType?: string;
  inventoryId?: string;
  fromDate?: Date;
  toDate?: Date;
}

export interface StockAdjustmentInput {
  inventoryId: string;
  movementType: "ADJUSTMENT_IN" | "ADJUSTMENT_OUT";
  quantity: number;
  notes?: string;
}

export const validateObjectId = (id: string): boolean => {
  return mongoose.Types.ObjectId.isValid(id);
};

export const validateStockAdjustment = (
  body: any,
): {
  valid: boolean;
  message?: string;
} => {
  if (!body.inventoryId) {
    return { valid: false, message: "Inventory ID is required" };
  }

  if (!validateObjectId(body.inventoryId)) {
    return { valid: false, message: "Invalid inventory ID" };
  }

  if (!["ADJUSTMENT_IN", "ADJUSTMENT_OUT"].includes(body.movementType)) {
    return {
      valid: false,
      message: "Invalid adjustment movement type",
    };
  }

  const quantity = Number(body.quantity);

  if (!Number.isInteger(quantity) || quantity <= 0) {
    return {
      valid: false,
      message: "Quantity must be a positive integer",
    };
  }

  if (body.notes !== undefined && (typeof body.notes !== "string" || body.notes.length > 1000)) {
    return {
      valid: false,
      message: "Notes must be a string of maximum 1000 characters",
    };
  }

  return { valid: true };
};

export const parseStockMovementFilters = (query: any): StockMovementFilters => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));

  const filters: StockMovementFilters = {
    page,
    limit,
  };

  if (query.search) {
    filters.search = String(query.search).trim();
  }

  if (query.movementType) {
    if (
      STOCK_MOVEMENT_TYPES.includes(query.movementType as (typeof STOCK_MOVEMENT_TYPES)[number])
    ) {
      filters.movementType = query.movementType;
    }
  }

  if (query.inventoryId && validateObjectId(query.inventoryId)) {
    filters.inventoryId = query.inventoryId;
  }

  if (query.fromDate) {
    const date = new Date(query.fromDate);
    if (!Number.isNaN(date.getTime())) {
      date.setHours(0, 0, 0, 0);
      filters.fromDate = date;
    }
  }

  if (query.toDate) {
    const date = new Date(query.toDate);
    if (!Number.isNaN(date.getTime())) {
      date.setHours(23, 59, 59, 999);
      filters.toDate = date;
    }
  }

  return filters;
};
