import type { Request, Response } from "express";
import {
  createAuditLog, getAuditLogs, getAuditLogById, getAuditLogSummary,
} from "./audit-log.service";
import { validateCreateAuditLog, validateAuditFilters } from "./audit-log.validation";

interface AuthenticatedRequest extends Request {
  authUser?: { id?: string; name?: string; email?: string; role?: string };
}

function authenticatedUserId(req: AuthenticatedRequest): string {
  return req.authUser?.id || "";
}

export const createAuditLogController = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const validationError = validateCreateAuditLog(req.body || {});
    if (validationError) return res.status(400).json({ success: false, message: validationError });

    const auditLog = await createAuditLog({
      ...req.body,
      userId: authenticatedUserId(req),
      userName: req.authUser?.name,
      userEmail: req.authUser?.email,
      userRole: req.authUser?.role,
      method: req.method,
      endpoint: req.originalUrl,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    return res.status(201).json({ success: true, message: "Audit log created successfully", auditLog });
  } catch (error) {
    console.error("Create audit log error:", error);
    return res.status(500).json({ success: false, message: "Failed to create audit log" });
  }
};

export const getAuditLogsController = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const validationError = validateAuditFilters(req.query as Record<string, unknown>);
    if (validationError) return res.status(400).json({ success: false, message: validationError });

    const result = await getAuditLogs(authenticatedUserId(req), {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 20,
      search: req.query.search as string,
      action: req.query.action as string,
      module: req.query.module as string,
      status: req.query.status as string,
      userId: req.query.userId as string,
      startDate: req.query.startDate as string,
      endDate: req.query.endDate as string,
    });

    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    console.error("Get audit logs error:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch audit logs" });
  }
};

export const getAuditLogSummaryController = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const summary = await getAuditLogSummary(authenticatedUserId(req));
    return res.status(200).json({ success: true, summary });
  } catch (error) {
    console.error("Audit log summary error:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch audit log summary" });
  }
};

export const getAuditLogDetailsController = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const log = await getAuditLogById(authenticatedUserId(req), req.params.id);
    return res.status(200).json({ success: true, auditLog: log });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch audit log";
    const statusCode = message === "Audit log not found" ? 404 : 400;
    return res.status(statusCode).json({ success: false, message });
  }
};
