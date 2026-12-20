import { NextFunction, Response } from "express";
import { AuthRequest } from "../../middleware/auth.middleware";
import * as paymentService from "./payment.service";

const requireOwner = (req: AuthRequest) => {
  const ownerId = req.authUser?.id;
  if (!ownerId) {
    const error = new Error("Unauthorized: authenticated user not found.") as Error & { statusCode: number };
    error.statusCode = 401;
    throw error;
  }
  return ownerId;
};

export const createPayment = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await paymentService.createPayment(requireOwner(req), req.body);
    res.status(201).json({ success: true, message: "Payment collected successfully.", data });
  } catch (error) { next(error); }
};

export const listPayments = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await paymentService.listPayments(requireOwner(req), req.query as any);
    res.status(200).json({ success: true, ...result });
  } catch (error) { next(error); }
};

export const getPaymentSummary = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await paymentService.getPaymentSummary(
      requireOwner(req),
      req.query.fromDate as string | undefined,
      req.query.toDate as string | undefined
    );
    res.status(200).json({ success: true, data });
  } catch (error) { next(error); }
};

export const getPaymentById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await paymentService.getPaymentById(requireOwner(req), req.params.id);
    res.status(200).json({ success: true, data });
  } catch (error) { next(error); }
};

export const getInvoicePayments = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await paymentService.getInvoicePayments(requireOwner(req), req.params.invoiceId);
    res.status(200).json({ success: true, data });
  } catch (error) { next(error); }
};

export const refundPayment = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await paymentService.refundPayment(requireOwner(req), req.params.id, req.body);
    res.status(201).json({ success: true, message: "Refund processed successfully.", data });
  } catch (error) { next(error); }
};
