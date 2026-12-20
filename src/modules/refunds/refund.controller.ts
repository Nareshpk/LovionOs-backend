import { NextFunction, Response } from "express";
import { AuthRequest } from "../../middleware/auth.middleware";
import * as refundService from "./refund.service";

const requireOwner = (req: AuthRequest) => {
  const ownerId = req.authUser?.id;
  if (!ownerId) {
    const error = new Error("Unauthorized: authenticated user not found.") as Error & { statusCode: number };
    error.statusCode = 401;
    throw error;
  }
  return ownerId;
};

export const createRefund = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await refundService.createRefund(requireOwner(req), req.body);
    res.status(201).json({ success: true, message: "Refund request created successfully.", data });
  } catch (error) { next(error); }
};

export const listRefunds = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await refundService.listRefunds(requireOwner(req), req.query as any);
    res.status(200).json({ success: true, ...result });
  } catch (error) { next(error); }
};

export const getRefundSummary = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await refundService.getRefundSummary(
      requireOwner(req),
      req.query.fromDate as string | undefined,
      req.query.toDate as string | undefined
    );
    res.status(200).json({ success: true, data });
  } catch (error) { next(error); }
};

export const getRefundById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await refundService.getRefundById(requireOwner(req), req.params.id);
    res.status(200).json({ success: true, data });
  } catch (error) { next(error); }
};

export const approveRefund = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await refundService.approveRefund(requireOwner(req), req.params.id);
    res.status(200).json({ success: true, message: "Refund approved successfully.", data });
  } catch (error) { next(error); }
};

export const rejectRefund = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await refundService.rejectRefund(requireOwner(req), req.params.id, req.body.reason);
    res.status(200).json({ success: true, message: "Refund rejected.", data });
  } catch (error) { next(error); }
};

export const completeRefund = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await refundService.completeRefund(requireOwner(req), req.params.id, req.body);
    res.status(200).json({ success: true, message: "Refund completed successfully.", data });
  } catch (error) { next(error); }
};

export const cancelRefund = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await refundService.cancelRefund(requireOwner(req), req.params.id);
    res.status(200).json({ success: true, message: "Refund request cancelled.", data });
  } catch (error) { next(error); }
};
