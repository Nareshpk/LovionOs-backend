import { NextFunction, Request, Response } from "express";
import {
  createConsultation,
  deleteConsultation,
  getConsultationById,
  getConsultations,
  updateConsultation,
} from "./consultation.service";
import {
  validateCreateConsultation,
} from "./consultation.validation";

interface AuthenticatedRequest extends Request {
  authUser?: { id: string };
}

const getOwnerId = (req: AuthenticatedRequest) => {
  const ownerId = req.authUser?.id;
  if (!ownerId) {
    throw Object.assign(new Error("Unauthorized"), { statusCode: 401 });
  }
  return ownerId;
};

const handleError = (error: unknown, next: NextFunction) => next(error);

export const createConsultationHandler = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const payload = validateCreateConsultation(req.body);
    const data = await createConsultation(getOwnerId(req), payload);
    res.status(201).json({ success: true, message: "Consultation created successfully", data });
  } catch (error) {
    handleError(error, next);
  }
};

export const getConsultationsHandler = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const result = await getConsultations(getOwnerId(req), {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: req.query.search as string,
      status: req.query.status as string,
      patientId: req.query.patientId as string,
      doctorId: req.query.doctorId as string,
      from: req.query.from as string,
      to: req.query.to as string,
    });
    res.status(200).json({ success: true, ...result });
  } catch (error) {
    handleError(error, next);
  }
};

export const getConsultationByIdHandler = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const data = await getConsultationById(getOwnerId(req), req.params.id);
    res.status(200).json({ success: true, data });
  } catch (error) {
    handleError(error, next);
  }
};

export const updateConsultationHandler = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const data = await updateConsultation(getOwnerId(req), req.params.id, req.body);
    res.status(200).json({ success: true, message: "Consultation updated successfully", data });
  } catch (error) {
    handleError(error, next);
  }
};

export const deleteConsultationHandler = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const result = await deleteConsultation(getOwnerId(req), req.params.id);
    res.status(200).json({ success: true, ...result });
  } catch (error) {
    handleError(error, next);
  }
};
