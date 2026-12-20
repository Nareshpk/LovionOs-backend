import { Request, Response, NextFunction } from "express";
import { Types } from "mongoose";

export function validateReportDates(req: Request, res: Response, next: NextFunction) {
  const { fromDate, toDate } = req.query;
  if (fromDate && (typeof fromDate !== "string" || Number.isNaN(Date.parse(fromDate)))) {
    return res.status(400).json({ success: false, message: "fromDate must be a valid date" });
  }
  if (toDate && (typeof toDate !== "string" || Number.isNaN(Date.parse(toDate)))) {
    return res.status(400).json({ success: false, message: "toDate must be a valid date" });
  }
  if (fromDate && toDate && new Date(fromDate as string) > new Date(toDate as string)) {
    return res.status(400).json({ success: false, message: "fromDate cannot be after toDate" });
  }
  next();
}

export function validateLedgerAccountId(req: Request, res: Response, next: NextFunction) {
  if (!Types.ObjectId.isValid(req.params.accountId)) {
    return res.status(400).json({ success: false, message: "Invalid accountId" });
  }
  next();
}
