import type { Request, Response } from "express";
import { BloodBankService } from "./blood-bank.service";

type AuthRequest = Request & { authUser?: { id?: string; _id?: string } };

function actorId(req: AuthRequest) {
  const id = req.authUser?.id || req.authUser?._id;
  if (!id) throw new Error("Authenticated user was not found in request.");
  return String(id);
}
function sendError(res: Response, error: unknown) {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  const status = /not found/i.test(message) ? 404 : /required|invalid|must be|cannot|not eligible|not ready|approve|already|unsupported|does not match|only/i.test(message) ? 400 : 500;
  return res.status(status).json({ success: false, message });
}
const handler = (fn: (req: AuthRequest, res: Response) => Promise<unknown>) =>
  async (req: Request, res: Response) => {
    try {
      const result = await fn(req as AuthRequest, res);
      if (!res.headersSent) res.json({ success: true, data: result });
    } catch (error) { sendError(res, error); }
  };

export const dashboard = handler((req) => BloodBankService.dashboard(actorId(req)));
export const getSettings = handler((req) => BloodBankService.getSettings(actorId(req)));
export const updateSettings = handler((req) => BloodBankService.updateSettings(actorId(req), req.body));
export const createDonor = handler((req) => BloodBankService.createDonor(actorId(req), req.body));
export const listDonors = handler((req) => BloodBankService.listDonors(actorId(req), req.query));
export const updateDonor = handler((req) => BloodBankService.updateDonor(actorId(req), req.params.id, req.body));
export const createDonation = handler((req) => BloodBankService.createDonation(actorId(req), req.body));
export const listDonations = handler((req) => BloodBankService.listDonations(actorId(req), req.query));
export const createScreening = handler((req) => BloodBankService.createScreening(actorId(req), req.body));
export const listScreenings = handler((req) => BloodBankService.listScreenings(actorId(req), req.query));
export const createUnit = handler((req) => BloodBankService.createUnit(actorId(req), req.body));
export const listUnits = handler((req) => BloodBankService.listUnits(actorId(req), req.query));
export const createRequest = handler((req) => BloodBankService.createRequest(actorId(req), req.body));
export const listRequests = handler((req) => BloodBankService.listRequests(actorId(req), req.query));
export const updateRequestStatus = handler((req) => BloodBankService.updateRequestStatus(actorId(req), req.params.id, req.body.status, req.body.approvedBy));
export const createCrossmatch = handler((req) => BloodBankService.createCrossmatch(actorId(req), req.body));
export const listCrossmatches = handler((req) => BloodBankService.listCrossmatches(actorId(req), req.query));
export const issueBlood = handler((req) => BloodBankService.issueBlood(actorId(req), req.body));
export const listIssues = handler((req) => BloodBankService.listIssues(actorId(req), req.query));
export const updateIssueStatus = handler((req) => BloodBankService.updateIssueStatus(actorId(req), req.params.id, req.body.status, req.body.returnReason));
export const inventorySummary = handler((req) => BloodBankService.getInventorySummary(actorId(req)));
