import { Response, NextFunction } from "express";
import { AuthRequest } from "../../middleware/auth.middleware";
import {
  createMedicalReport,
  getMedicalReports,
  getMedicalReportById,
  updateMedicalReport,
  updateMedicalReportStatus,
  deleteMedicalReport,
  getMedicalReportSummary,
} from "./medical-report.service";
import {
  validateCreateMedicalReport,
  validateUpdateMedicalReport,
} from "./medical-report.validation";

const getOwnerId = (req: AuthRequest): string => {
  const ownerId = req.authUser?.id;
  if (!ownerId) throw new Error("Unauthorized: User ID not found");
  return String(ownerId);
};

const handleError = (error: any, next: NextFunction) => {
  next(error);
};

export const createMedicalReportController = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const errors = validateCreateMedicalReport(req.body);
    if (errors.length) return res.status(400).json({ success: false, message: "Validation failed", errors });

    const result = await createMedicalReport(getOwnerId(req), req.body);
    return res.status(201).json({ success: true, message: "Medical report created successfully", data: result });
  } catch (error) { return handleError(error, next); }
};

export const getMedicalReportsController = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await getMedicalReports(getOwnerId(req), {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: req.query.search as string,
      patientId: req.query.patientId as string,
      category: req.query.category as string,
      status: req.query.status as string,
      fromDate: req.query.fromDate as string,
      toDate: req.query.toDate as string,
    });
    return res.status(200).json({ success: true, message: "Medical reports fetched successfully", ...result });
  } catch (error) { return handleError(error, next); }
};

export const getMedicalReportByIdController = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await getMedicalReportById(getOwnerId(req), req.params.id);
    return res.status(200).json({ success: true, message: "Medical report fetched successfully", data: result });
  } catch (error) { return handleError(error, next); }
};

export const updateMedicalReportController = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const errors = validateUpdateMedicalReport(req.body);
    if (errors.length) return res.status(400).json({ success: false, message: "Validation failed", errors });

    const result = await updateMedicalReport(getOwnerId(req), req.params.id, req.body);
    return res.status(200).json({ success: true, message: "Medical report updated successfully", data: result });
  } catch (error) { return handleError(error, next); }
};

export const updateMedicalReportStatusController = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const allowed = ["DRAFT", "PENDING", "VERIFIED", "REJECTED", "ARCHIVED"];
    if (!allowed.includes(req.body?.status)) {
      return res.status(400).json({ success: false, message: `status must be one of: ${allowed.join(", ")}` });
    }
    const result = await updateMedicalReportStatus(
      getOwnerId(req), req.params.id, req.body.status, req.body.rejectionReason
    );
    return res.status(200).json({ success: true, message: "Medical report status updated successfully", data: result });
  } catch (error) { return handleError(error, next); }
};

export const deleteMedicalReportController = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await deleteMedicalReport(getOwnerId(req), req.params.id);
    return res.status(200).json({ success: true, message: "Medical report deleted successfully" });
  } catch (error) { return handleError(error, next); }
};

export const getMedicalReportSummaryController = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await getMedicalReportSummary(getOwnerId(req));
    return res.status(200).json({ success: true, data: result });
  } catch (error) { return handleError(error, next); }
};
