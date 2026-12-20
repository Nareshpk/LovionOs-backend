import type { Request, Response } from "express";
import { Types } from "mongoose";

import * as accountService from "./account.service";
import { validateAccount, validateJournal } from "./account.validation";
import Hospital from "../hospitals/hospital.model";

export interface AuthenticatedRequest extends Request {
  authUser?: { id?: string; _id?: string; [key: string]: unknown };
}

async function getHospitalId(req: AuthenticatedRequest): Promise<Types.ObjectId> {
  const ownerId = req.authUser?.id || req.authUser?._id;
  if (!ownerId || !Types.ObjectId.isValid(String(ownerId)))
    throw new Error("Authenticated user not found.");
  const hospital: any = await Hospital.findOne({ ownerId: new Types.ObjectId(String(ownerId)) })
    .select("_id")
    .lean();
  if (!hospital) throw new Error("Hospital not found for this user.");
  return hospital._id as Types.ObjectId;
}

function sendError(res: Response, error: unknown, fallback = "Something went wrong") {
  const message = error instanceof Error ? error.message : fallback;
  const status = /not found/i.test(message)
    ? 404
    : /already exists|duplicate key/i.test(message)
      ? 409
      : 400;
  return res.status(status).json({ success: false, message });
}

export async function seedAccounts(req: AuthenticatedRequest, res: Response) {
  try {
    const hospitalId = await getHospitalId(req);
    const data = await accountService.seedDefaultAccounts(hospitalId);
    return res
      .status(200)
      .json({ success: true, message: "Default chart of accounts initialized.", data });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function getAccounts(req: AuthenticatedRequest, res: Response) {
  try {
    const hospitalId = await getHospitalId(req);
    const data = await accountService.listAccounts(hospitalId, req.query);
    return res.json({ success: true, data });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function createAccount(req: AuthenticatedRequest, res: Response) {
  try {
    const parsed = validateAccount(req.body);
    if (!parsed.value)
      return res
        .status(422)
        .json({ success: false, message: "Validation failed.", errors: parsed.errors });
    const hospitalId = await getHospitalId(req);
    const data = await accountService.createAccount(hospitalId, parsed.value);
    return res.status(201).json({ success: true, message: "Account created successfully.", data });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function updateAccount(req: AuthenticatedRequest, res: Response) {
  try {
    const body = req.body || {};
    const update: any = {};
    if (
      body.code !== undefined ||
      body.name !== undefined ||
      body.type !== undefined ||
      body.group !== undefined ||
      body.openingBalance !== undefined ||
      body.openingBalanceSide !== undefined
    ) {
      const parsed = validateAccount({
        ...body,
        code: body.code ?? "TEMP",
        name: body.name ?? "TEMP",
        type: body.type ?? "asset",
        group: body.group ?? "General",
      });
      if (!parsed.value)
        return res
          .status(422)
          .json({ success: false, message: "Validation failed.", errors: parsed.errors });
      Object.assign(update, body);
    }
    for (const key of ["description", "parentAccountId", "status"])
      if (body[key] !== undefined) update[key] = body[key];
    if (!Object.keys(update).length)
      return res.status(422).json({ success: false, message: "At least one field is required." });
    if (update.status && !["active", "inactive"].includes(update.status))
      return res
        .status(422)
        .json({ success: false, message: "Status must be active or inactive." });
    const hospitalId = await getHospitalId(req);
    const data = await accountService.updateAccount(hospitalId, req.params.id, update);
    return res.json({ success: true, message: "Account updated successfully.", data });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function createJournal(req: AuthenticatedRequest, res: Response) {
  try {
    const parsed = validateJournal(req.body);
    if (!parsed.value)
      return res
        .status(422)
        .json({ success: false, message: "Validation failed.", errors: parsed.errors });
    const hospitalId = await getHospitalId(req);
    const data = await accountService.createJournalEntry(
      hospitalId,
      parsed.value,
      String(req.authUser?.id || req.authUser?._id || ""),
    );
    return res
      .status(201)
      .json({ success: true, message: "Journal entry posted successfully.", data });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function getJournals(req: AuthenticatedRequest, res: Response) {
  try {
    const hospitalId = await getHospitalId(req);
    const result = await accountService.listJournalEntries(hospitalId, req.query);
    return res.json({ success: true, ...result });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function getJournal(req: AuthenticatedRequest, res: Response) {
  try {
    const hospitalId = await getHospitalId(req);
    const data = await accountService.getJournalEntry(hospitalId, req.params.id);
    return res.json({ success: true, data });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function getLedger(req: AuthenticatedRequest, res: Response) {
  try {
    const hospitalId = await getHospitalId(req);
    const data = await accountService.getLedger(
      hospitalId,
      req.params.accountId,
      String(req.query.from || "") || undefined,
      String(req.query.to || "") || undefined,
    );
    return res.json({ success: true, data });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function getTrialBalance(req: AuthenticatedRequest, res: Response) {
  try {
    const hospitalId = await getHospitalId(req);
    const data = await accountService.getTrialBalance(
      hospitalId,
      String(req.query.from || "") || undefined,
      String(req.query.to || "") || undefined,
    );
    return res.json({ success: true, data });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function getProfitAndLoss(req: AuthenticatedRequest, res: Response) {
  try {
    const hospitalId = await getHospitalId(req);
    const data = await accountService.getProfitAndLoss(
      hospitalId,
      String(req.query.from || "") || undefined,
      String(req.query.to || "") || undefined,
    );
    return res.json({ success: true, data });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function getBalanceSheet(req: AuthenticatedRequest, res: Response) {
  try {
    const hospitalId = await getHospitalId(req);
    const data = await accountService.getBalanceSheet(
      hospitalId,
      String(req.query.to || "") || undefined,
    );
    return res.json({ success: true, data });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function getSummary(req: AuthenticatedRequest, res: Response) {
  try {
    const hospitalId = await getHospitalId(req);
    const data = await accountService.getAccountsSummary(hospitalId);
    return res.json({ success: true, data });
  } catch (error) {
    return sendError(res, error);
  }
}
