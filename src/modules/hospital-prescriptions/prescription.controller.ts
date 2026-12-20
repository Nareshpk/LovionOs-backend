import { Request, Response, NextFunction } from "express";
import { AuthRequest } from "../../middleware/auth.middleware";
import {
  createPrescription,
  getPrescriptions,
  getPrescriptionById,
  updatePrescription,
  deletePrescription,
} from "./prescription.service";
import { validatePrescription } from "./prescription.validation";

const getOwnerId = (req: AuthRequest): string => {
  const ownerId = req.authUser?.id;

  if (!ownerId) {
    throw new Error("Unauthorized: User ID not found");
  }

  return String(ownerId);
};

export const createPrescriptionController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const errors = validatePrescription(req.body);

    if (errors.length) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    const result = await createPrescription(getOwnerId(req), req.body);

    return res.status(201).json({
      success: true,
      message: "Prescription created successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getPrescriptionsController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await getPrescriptions(getOwnerId(req), {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: req.query.search as string,
      status: req.query.status as string,
      patientId: req.query.patientId as string,
      doctorId: req.query.doctorId as string,
      fromDate: req.query.fromDate as string,
      toDate: req.query.toDate as string,
    });

    return res.status(200).json({
      success: true,
      message: "Prescriptions fetched successfully",
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

export const getPrescriptionByIdController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await getPrescriptionById(getOwnerId(req), req.params.id);

    return res.status(200).json({
      success: true,
      message: "Prescription fetched successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const updatePrescriptionController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const errors = validatePrescription(req.body, true);

    if (errors.length) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors,
      });
    }

    const result = await updatePrescription(getOwnerId(req), req.params.id, req.body);

    return res.status(200).json({
      success: true,
      message: "Prescription updated successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const deletePrescriptionController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await deletePrescription(getOwnerId(req), req.params.id);

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};
