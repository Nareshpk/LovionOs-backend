import { Request, Response } from "express";
import {
  getBalanceSheet,
  getCashFlow,
  getFinancialReportSummary,
  getGeneralLedger,
  getProfitAndLoss,
  getTrialBalance,
} from "./financial-reports.service";

type AuthRequest = Request & { authUser?: { id?: string } };

function ownerId(req: AuthRequest) {
  const id = req.authUser?.id;
  if (!id) throw new Error("Unauthorized: owner not found");
  return id;
}

function range(req: Request) {
  return {
    fromDate: typeof req.query.fromDate === "string" ? req.query.fromDate : undefined,
    toDate: typeof req.query.toDate === "string" ? req.query.toDate : undefined,
  };
}

function sendError(res: Response, error: unknown) {
  const message = error instanceof Error ? error.message : "Something went wrong";
  const status = message.includes("not found") ? 404 : message.includes("Unauthorized") ? 401 : 400;
  return res.status(status).json({ success: false, message });
}

export async function financialReportSummary(req: Request, res: Response) {
  try {
    const data = await getFinancialReportSummary(ownerId(req as AuthRequest), range(req));
    return res.json({ success: true, data });
  } catch (error) { return sendError(res, error); }
}

export async function trialBalanceReport(req: Request, res: Response) {
  try {
    const data = await getTrialBalance(ownerId(req as AuthRequest), range(req));
    return res.json({ success: true, data });
  } catch (error) { return sendError(res, error); }
}

export async function profitAndLossReport(req: Request, res: Response) {
  try {
    const data = await getProfitAndLoss(ownerId(req as AuthRequest), range(req));
    return res.json({ success: true, data });
  } catch (error) { return sendError(res, error); }
}

export async function balanceSheetReport(req: Request, res: Response) {
  try {
    const data = await getBalanceSheet(ownerId(req as AuthRequest), range(req));
    return res.json({ success: true, data });
  } catch (error) { return sendError(res, error); }
}

export async function cashFlowReport(req: Request, res: Response) {
  try {
    const data = await getCashFlow(ownerId(req as AuthRequest), range(req));
    return res.json({ success: true, data });
  } catch (error) { return sendError(res, error); }
}

export async function generalLedgerReport(req: Request, res: Response) {
  try {
    const accountId = typeof req.params.accountId === "string" ? req.params.accountId : "";
    const data = await getGeneralLedger(ownerId(req as AuthRequest), accountId, range(req));
    return res.json({ success: true, data });
  } catch (error) { return sendError(res, error); }
}
