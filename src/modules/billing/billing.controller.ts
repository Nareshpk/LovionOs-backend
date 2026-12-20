import { NextFunction, Request, Response } from "express";
import { AuthRequest } from "../../middleware/auth.middleware";
import * as billingService from "./billing.service";

const getOwnerId = (req: AuthRequest) => req.authUser?.id;

const requireOwner = (req: AuthRequest) => {
  const ownerId = getOwnerId(req);
  if (!ownerId) {
    const error = new Error("Unauthorized: authenticated user not found.") as Error & { statusCode: number };
    error.statusCode = 401;
    throw error;
  }
  return ownerId;
};

export const createBilling = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await billingService.createBilling(requireOwner(req), req.body);
    res.status(201).json({ success: true, message: "Invoice created successfully.", data: result });
  } catch (error) { next(error); }
};

export const listBillings = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await billingService.listBillings(requireOwner(req), req.query as any);
    res.status(200).json({ success: true, ...result });
  } catch (error) { next(error); }
};

export const getBillingSummary = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await billingService.getBillingSummary(requireOwner(req));
    res.status(200).json({ success: true, data: result });
  } catch (error) { next(error); }
};

export const getBillingById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await billingService.getBillingById(requireOwner(req), req.params.id);
    res.status(200).json({ success: true, data: result });
  } catch (error) { next(error); }
};

export const updateBilling = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await billingService.updateBilling(requireOwner(req), req.params.id, req.body);
    res.status(200).json({ success: true, message: "Invoice updated successfully.", data: result });
  } catch (error) { next(error); }
};

export const updateBillingStatus = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await billingService.updateBillingStatus(requireOwner(req), req.params.id, req.body.status);
    res.status(200).json({ success: true, message: "Invoice status updated successfully.", data: result });
  } catch (error) { next(error); }
};

export const deleteBilling = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await billingService.deleteBilling(requireOwner(req), req.params.id);
    res.status(200).json({ success: true, ...result });
  } catch (error) { next(error); }
};
