import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";

type AnyRecord = Record<string, any>;

const fail = (message: string, statusCode = 400) => {
  const error = new Error(message) as Error & { statusCode: number };
  error.statusCode = statusCode;
  return error;
};

const isObjectId = (value: unknown): value is string =>
  typeof value === "string" && Types.ObjectId.isValid(value) && new Types.ObjectId(value).toString() === value;

const isPositiveAmount = (value: unknown) =>
  (typeof value === "number" || (typeof value === "string" && value.trim() !== "")) &&
  Number.isFinite(Number(value)) && Number(value) > 0;

const methods = ["cash", "upi", "card", "net_banking", "cheque", "insurance", "other"];

const validateDate = (value: unknown, field: string) => {
  if (value !== undefined && value !== null && value !== "" && Number.isNaN(new Date(value as string).getTime())) {
    throw fail(`${field} is invalid.`);
  }
};

export const validateCreatePayment = (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body as AnyRecord;
    if (!body || !isObjectId(body.billingId)) throw fail("A valid billingId is required.");
    if (!isPositiveAmount(body.amount)) throw fail("amount must be greater than zero.");
    if (!methods.includes(body.method)) throw fail(`method must be one of: ${methods.join(", ")}.`);
    if (body.referenceNumber !== undefined && (typeof body.referenceNumber !== "string" || body.referenceNumber.length > 120)) {
      throw fail("referenceNumber must be a string up to 120 characters.");
    }
    if (body.notes !== undefined && (typeof body.notes !== "string" || body.notes.length > 1000)) {
      throw fail("notes must be a string up to 1000 characters.");
    }
    validateDate(body.receivedAt, "receivedAt");
    next();
  } catch (error) { next(error); }
};

export const validatePaymentId = (req: Request, res: Response, next: NextFunction) => {
  if (!isObjectId(req.params.id)) return next(fail("Invalid payment ID."));
  next();
};

export const validateInvoiceId = (req: Request, res: Response, next: NextFunction) => {
  if (!isObjectId(req.params.invoiceId)) return next(fail("Invalid invoice ID."));
  next();
};

export const validateRefundPayment = (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body as AnyRecord;
    if (!body || !isPositiveAmount(body.amount)) throw fail("Refund amount must be greater than zero.");
    if (body.method !== undefined && !methods.includes(body.method)) throw fail(`method must be one of: ${methods.join(", ")}.`);
    if (body.referenceNumber !== undefined && (typeof body.referenceNumber !== "string" || body.referenceNumber.length > 120)) {
      throw fail("referenceNumber must be a string up to 120 characters.");
    }
    if (body.notes !== undefined && (typeof body.notes !== "string" || body.notes.length > 1000)) {
      throw fail("notes must be a string up to 1000 characters.");
    }
    validateDate(body.receivedAt, "receivedAt");
    next();
  } catch (error) { next(error); }
};
