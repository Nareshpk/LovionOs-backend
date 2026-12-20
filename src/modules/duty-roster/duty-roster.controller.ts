import { Request, Response } from "express";
import DutyRosterService from "./duty-roster.service";
import {
  validateCreateDutyRoster,
  validateDutyRosterListQuery,
  validateUpdateDutyRoster,
} from "./duty-roster.validation";

interface AuthenticatedRequest extends Request {
  authUser?: { id: string };
}

const getOwnerId = (req: AuthenticatedRequest) => req.authUser?.id || "";

const sendError = (res: Response, error: unknown, fallback: string) => {
  const message = error instanceof Error ? error.message : fallback;
  const status =
    message.includes("not found") ? 404 :
    message.includes("already has") ? 409 :
    message.includes("Invalid") || message.includes("required") || message.includes("Only active") ? 400 :
    500;

  return res.status(status).json({
    success: false,
    message: status === 500 ? fallback : message,
    ...(status === 500 ? { details: message } : {}),
  });
};

export const createDutyRoster = async (req: AuthenticatedRequest, res: Response) => {
  const validation = validateCreateDutyRoster(req.body);
  if (!validation.valid || !validation.data) {
    return res.status(400).json({ success: false, message: "Validation failed.", errors: validation.errors });
  }

  try {
    const record = await DutyRosterService.create(getOwnerId(req), validation.data);
    return res.status(201).json({
      success: true,
      message: "Duty roster created successfully.",
      data: record,
    });
  } catch (error) {
    return sendError(res, error, "Unable to create duty roster.");
  }
};

export const getDutyRosters = async (req: AuthenticatedRequest, res: Response) => {
  const validation = validateDutyRosterListQuery(req.query);
  if (!validation.valid || !validation.data) {
    return res.status(400).json({ success: false, message: "Invalid filters.", errors: validation.errors });
  }

  try {
    const result = await DutyRosterService.list(getOwnerId(req), validation.data);
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return sendError(res, error, "Unable to fetch duty rosters.");
  }
};

export const getDutyRosterById = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const record = await DutyRosterService.getById(getOwnerId(req), req.params.rosterId);
    return res.status(200).json({ success: true, data: record });
  } catch (error) {
    return sendError(res, error, "Unable to fetch duty roster.");
  }
};

export const updateDutyRoster = async (req: AuthenticatedRequest, res: Response) => {
  const validation = validateUpdateDutyRoster(req.body);
  if (!validation.valid || !validation.data) {
    return res.status(400).json({ success: false, message: "Validation failed.", errors: validation.errors });
  }

  try {
    const record = await DutyRosterService.update(
      getOwnerId(req),
      req.params.rosterId,
      validation.data
    );
    return res.status(200).json({
      success: true,
      message: "Duty roster updated successfully.",
      data: record,
    });
  } catch (error) {
    return sendError(res, error, "Unable to update duty roster.");
  }
};

export const deleteDutyRoster = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await DutyRosterService.remove(getOwnerId(req), req.params.rosterId);
    return res.status(200).json({
      success: true,
      message: "Duty roster deleted successfully.",
      data: result,
    });
  } catch (error) {
    return sendError(res, error, "Unable to delete duty roster.");
  }
};

export const getDutyRosterSummary = async (req: AuthenticatedRequest, res: Response) => {
  const date = typeof req.query.date === "string" ? req.query.date : undefined;
  const fromDate = typeof req.query.fromDate === "string" ? req.query.fromDate : undefined;
  const toDate = typeof req.query.toDate === "string" ? req.query.toDate : undefined;

  try {
    const summary = await DutyRosterService.summary(getOwnerId(req), date, fromDate, toDate);
    return res.status(200).json({ success: true, data: summary });
  } catch (error) {
    return sendError(res, error, "Unable to fetch duty roster summary.");
  }
};
