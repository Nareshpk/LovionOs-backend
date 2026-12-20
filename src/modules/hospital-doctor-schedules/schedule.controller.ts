import type { Response, NextFunction } from "express";
import type { AuthRequest } from "../../middleware/auth.middleware";

import {
  createBulkSchedules,
  getSchedules,
  getScheduleById,
  updateSchedule,
  deactivateSchedule,
} from "./schedule.service";

const getOwnerId = (req: AuthRequest): string => {
  const ownerId = req.authUser?.id;

  if (!ownerId) {
    throw Object.assign(new Error("Unauthorized."), {
      statusCode: 401,
    });
  }

  return ownerId.toString();
};

export const createBulkScheduleController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const schedules = await createBulkSchedules(getOwnerId(req), req.body);

    res.status(201).json({
      success: true,
      message: "Doctor schedules created successfully.",
      schedules,
    });
  } catch (error) {
    next(error);
  }
};

export const getSchedulesController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await getSchedules(getOwnerId(req), {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      doctorId: req.query.doctorId?.toString(),
      dayOfWeek: req.query.dayOfWeek?.toString(),
      status: req.query.status?.toString(),
      from: req.query.from?.toString(),
      to: req.query.to?.toString(),
    });

    res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

export const getScheduleByIdController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const schedule = await getScheduleById(getOwnerId(req), req.params.id);

    res.status(200).json({
      success: true,
      schedule,
    });
  } catch (error) {
    next(error);
  }
};

export const updateScheduleController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const schedule = await updateSchedule(getOwnerId(req), req.params.id, req.body);

    res.status(200).json({
      success: true,
      message: "Doctor schedule updated successfully.",
      schedule,
    });
  } catch (error) {
    next(error);
  }
};

export const deactivateScheduleController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const schedule = await deactivateSchedule(getOwnerId(req), req.params.id);

    res.status(200).json({
      success: true,
      message: "Doctor schedule deactivated successfully.",
      schedule,
    });
  } catch (error) {
    next(error);
  }
};
