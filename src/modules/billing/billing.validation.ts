import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";

type AnyRecord = Record<string, any>;

const fail = (message: string, statusCode = 400) => {
  const error = new Error(message) as Error & { statusCode: number };
  error.statusCode = statusCode;
  return error;
};

const isObjectId = (value: unknown): boolean =>
  typeof value === "string" && Types.ObjectId.isValid(value) && new Types.ObjectId(value).toString() === value;

const isNonNegativeNumber = (value: unknown): boolean =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

export const validateCreateBilling = (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body as AnyRecord;
    if (!body || !isObjectId(body.patientId)) throw fail("A valid patientId is required.");
    if (body.doctorId && !isObjectId(body.doctorId)) throw fail("doctorId must be a valid MongoDB ObjectId.");
    if (!Array.isArray(body.items) || body.items.length === 0) throw fail("At least one billing item is required.");
    if (body.items.length > 100) throw fail("A maximum of 100 billing items is allowed.");

    body.items.forEach((item: AnyRecord, index: number) => {
      if (!item || typeof item.description !== "string" || !item.description.trim()) {
        throw fail(`Item ${index + 1}: description is required.`);
      }
      if (item.quantity === undefined || !Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0) {
        throw fail(`Item ${index + 1}: quantity must be greater than zero.`);
      }
      if (item.unitPrice === undefined || !isNonNegativeNumber(Number(item.unitPrice))) {
        throw fail(`Item ${index + 1}: unitPrice must be zero or greater.`);
      }
      if (item.discountAmount !== undefined && !isNonNegativeNumber(Number(item.discountAmount))) {
        throw fail(`Item ${index + 1}: discountAmount cannot be negative.`);
      }
      if (item.taxPercent !== undefined && (!Number.isFinite(Number(item.taxPercent)) || Number(item.taxPercent) < 0 || Number(item.taxPercent) > 100)) {
        throw fail(`Item ${index + 1}: taxPercent must be between 0 and 100.`);
      }
    });

    if (body.dueDate && Number.isNaN(Date.parse(body.dueDate))) throw fail("dueDate is invalid.");
    if (body.invoiceDate && Number.isNaN(Date.parse(body.invoiceDate))) throw fail("invoiceDate is invalid.");
    next();
  } catch (error) {
    next(error);
  }
};

export const validateBillingId = (req: Request, res: Response, next: NextFunction) => {
  if (!isObjectId(req.params.id)) return next(fail("Invalid billing ID."));
  next();
};

export const validateUpdateBilling = (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body as AnyRecord;
    if (body.patientId !== undefined) throw fail("patientId cannot be changed after invoice creation.");
    if (body.amountPaid !== undefined || body.balanceDue !== undefined || body.paymentStatus !== undefined) {
      throw fail("Payment fields must be updated through the Payments module.");
    }
    if (body.items !== undefined) {
      if (!Array.isArray(body.items) || body.items.length === 0) throw fail("At least one billing item is required.");
      body.items.forEach((item: AnyRecord, index: number) => {
        if (!item.description || !Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0 ||
            !isNonNegativeNumber(Number(item.unitPrice))) {
          throw fail(`Billing item ${index + 1} is invalid.`);
        }
      });
    }
    if (body.dueDate && Number.isNaN(Date.parse(body.dueDate))) throw fail("dueDate is invalid.");
    next();
  } catch (error) {
    next(error);
  }
};

export const validateBillingStatus = (req: Request, res: Response, next: NextFunction) => {
  const { status } = req.body || {};
  if (!["draft", "issued", "cancelled"].includes(status)) {
    return next(fail("status must be draft, issued, or cancelled."));
  }
  next();
};
