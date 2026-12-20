import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";

type AnyRecord = Record<string, any>;

const fail = (message: string, statusCode = 400) => {
  const error = new Error(message) as Error & { statusCode: number };
  error.statusCode = statusCode;
  return error;
};

const isObjectId = (value: unknown): value is string =>
  typeof value === "string" &&
  Types.ObjectId.isValid(value) &&
  new Types.ObjectId(value).toString() === value;

const isPositiveAmount = (value: unknown) =>
  (typeof value === "number" || (typeof value === "string" && value.trim() !== "")) &&
  Number.isFinite(Number(value)) && Number(value) > 0;

const methods = ["cash", "upi", "card", "net_banking", "cheque", "insurance", "other"];

const validateOptionalText = (value: unknown, field: string, max: number) => {
  if (value !== undefined && (typeof value !== "string" || value.length > max)) {
    throw fail(`${field} must be a string up to ${max} characters.`);
  }
};

export const validateCreateRefund = (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body as AnyRecord;
    if (!body || !isObjectId(body.paymentId)) throw fail("A valid paymentId is required.");
    if (!isPositiveAmount(body.amount)) throw fail("Refund amount must be greater than zero.");
    if (typeof body.reason !== "string" || !body.reason.trim()) throw fail("Refund reason is required.");
    if (body.method !== undefined && !methods.includes(body.method)) {
      throw fail(`method must be one of: ${methods.join(", ")}.`);
    }
    validateOptionalText(body.reason, "reason", 500);
    validateOptionalText(body.referenceNumber, "referenceNumber", 120);
    validateOptionalText(body.notes, "notes", 1000);
    next();
  } catch (error) { next(error); }
};

export const validateRefundId = (req: Request, res: Response, next: NextFunction) => {
  if (!isObjectId(req.params.id)) return next(fail("Invalid refund ID."));
  next();
};

export const validateRejectRefund = (req: Request, res: Response, next: NextFunction) => {
  try {
    if (typeof req.body?.reason !== "string" || !req.body.reason.trim()) {
      throw fail("Rejection reason is required.");
    }
    validateOptionalText(req.body.reason, "reason", 500);
    next();
  } catch (error) { next(error); }
};

export const validateCompleteRefund = (req: Request, res: Response, next: NextFunction) => {
  try {
    validateOptionalText(req.body?.referenceNumber, "referenceNumber", 120);
    validateOptionalText(req.body?.notes, "notes", 1000);
    next();
  } catch (error) { next(error); }
};
