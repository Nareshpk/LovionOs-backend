import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";

type AnyRecord = Record<string, unknown>;

const isObject = (value: unknown): value is AnyRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const sendError = (res: Response, message: string, statusCode = 400) =>
  res.status(statusCode).json({ success: false, message });

export const validateObjectIdParam =
  (paramName = "id") =>
  (req: Request, res: Response, next: NextFunction) => {
    const value = req.params[paramName];
    if (!value || !Types.ObjectId.isValid(value)) {
      return sendError(res, `Invalid ${paramName}`);
    }
    next();
  };

export const validateProvider = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const body = req.body as AnyRecord;
  if (!isObject(body) || typeof body.name !== "string" || !body.name.trim()) {
    return sendError(res, "Provider name is required");
  }
  if (body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.email))) {
    return sendError(res, "Enter a valid provider email");
  }
  next();
};

export const validatePolicy = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const body = req.body as AnyRecord;
  const required = ["patientId", "providerId", "policyNumber", "policyHolderName"];
  for (const field of required) {
    if (!body?.[field]) return sendError(res, `${field} is required`);
  }
  if (!Types.ObjectId.isValid(String(body.patientId))) {
    return sendError(res, "Invalid patientId");
  }
  if (!Types.ObjectId.isValid(String(body.providerId))) {
    return sendError(res, "Invalid providerId");
  }
  const coverage = Number(body.coverageAmount);
  if (!Number.isFinite(coverage) || coverage < 0) {
    return sendError(res, "coverageAmount must be a valid non-negative number");
  }
  const from = new Date(String(body.validFrom));
  const to = new Date(String(body.validTo));
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) {
    return sendError(res, "Enter valid policy dates; validTo must be on or after validFrom");
  }
  next();
};

export const validateClaim = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const body = req.body as AnyRecord;
  const required = ["patientId", "policyId", "providerId", "claimedAmount"];
  for (const field of required) {
    if (body?.[field] === undefined || body?.[field] === null || body?.[field] === "") {
      return sendError(res, `${field} is required`);
    }
  }
  for (const field of ["patientId", "policyId", "providerId", "invoiceId"]) {
    if (body[field] && !Types.ObjectId.isValid(String(body[field]))) {
      return sendError(res, `Invalid ${field}`);
    }
  }
  const amount = Number(body.claimedAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return sendError(res, "claimedAmount must be greater than zero");
  }
  next();
};

export const validateClaimStatus = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const allowed = [
    "draft",
    "submitted",
    "under_review",
    "approved",
    "partially_approved",
    "rejected",
    "settled",
    "cancelled",
  ];
  if (!allowed.includes(String(req.body?.status))) {
    return sendError(res, "Invalid claim status");
  }
  const amount = req.body?.approvedAmount;
  if (amount !== undefined && (!Number.isFinite(Number(amount)) || Number(amount) < 0)) {
    return sendError(res, "approvedAmount must be a non-negative number");
  }
  const settled = req.body?.settledAmount;
  if (settled !== undefined && (!Number.isFinite(Number(settled)) || Number(settled) < 0)) {
    return sendError(res, "settledAmount must be a non-negative number");
  }
  next();
};
