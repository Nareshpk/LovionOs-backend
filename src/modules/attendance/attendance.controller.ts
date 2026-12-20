import { NextFunction, Request, Response } from "express";
import * as AttendanceService from "./attendance.service";
import {
  validateCheckIn,
  validateCheckOut,
  validateListQuery,
  validateManualAttendance,
} from "./attendance.validation";

type AuthRequest = Request & {
  authUser?: { id?: string };
};

function getUserId(req: AuthRequest): string {
  const id = req.authUser?.id;
  if (!id) {
    const error = new Error("Unauthorized") as Error & { statusCode: number };
    error.statusCode = 401;
    throw error;
  }
  return id;
}

function sendError(res: Response, error: unknown) {
  const err = error as { message?: string; statusCode?: number; code?: number };
  const message = err?.message || "Something went wrong.";
  const status =
    err?.statusCode ||
    (err?.code === 11000 ? 409 : 500);
  return res.status(status).json({ success: false, message });
}

export const checkIn = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const validation = validateCheckIn(req.body);
    if (validation.errors.length) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.errors,
      });
      return;
    }

    const actorId = getUserId(req);
    const attendance = await AttendanceService.checkIn(
      actorId,
      actorId,
      validation.value,
    );

    res.status(201).json({
      success: true,
      message: "Check-in recorded successfully.",
      attendance,
    });
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode || (error as { code?: number }).code === 11000) {
      sendError(res, error);
      return;
    }
    next(error);
  }
};

export const checkOut = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const validation = validateCheckOut(req.body);
    if (validation.errors.length) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.errors,
      });
      return;
    }

    const actorId = getUserId(req);
    const attendance = await AttendanceService.checkOut(
      actorId,
      actorId,
      req.params.attendanceId,
      validation.value,
    );

    res.status(200).json({
      success: true,
      message: "Check-out recorded successfully.",
      attendance,
    });
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode) {
      sendError(res, error);
      return;
    }
    next(error);
  }
};

export const createManualAttendance = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const validation = validateManualAttendance(req.body);
    if (validation.errors.length) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.errors,
      });
      return;
    }

    const actorId = getUserId(req);
    const attendance = await AttendanceService.createManualAttendance(
      actorId,
      actorId,
      validation.value,
    );

    res.status(201).json({
      success: true,
      message: "Attendance saved successfully.",
      attendance,
    });
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode || (error as { code?: number }).code === 11000) {
      sendError(res, error);
      return;
    }
    next(error);
  }
};

export const getAttendance = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const validation = validateListQuery(req.query as Record<string, unknown>);
    if (validation.errors.length) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.errors,
      });
      return;
    }

    const result = await AttendanceService.listAttendance(
      getUserId(req),
      validation.value,
    );

    res.status(200).json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
};

export const getAttendanceSummary = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const validation = validateListQuery({
      date: req.query.date,
      fromDate: req.query.fromDate,
      toDate: req.query.toDate,
      page: 1,
      limit: 1,
    });
    if (validation.errors.length) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.errors,
      });
      return;
    }

    const summary = await AttendanceService.getAttendanceSummary(
      getUserId(req),
      validation.value,
    );

    res.status(200).json({ success: true, summary });
  } catch (error) {
    next(error);
  }
};

export const updateAttendance = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const validation = validateManualAttendance(req.body);
    if (validation.errors.length) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.errors,
      });
      return;
    }

    const actorId = getUserId(req);
    const attendance = await AttendanceService.updateAttendance(
      actorId,
      actorId,
      req.params.attendanceId,
      validation.value,
    );

    res.status(200).json({
      success: true,
      message: "Attendance updated successfully.",
      attendance,
    });
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode || (error as { code?: number }).code === 11000) {
      sendError(res, error);
      return;
    }
    next(error);
  }
};

export const deleteAttendance = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const result = await AttendanceService.deleteAttendance(
      getUserId(req),
      req.params.attendanceId,
    );

    res.status(200).json({
      success: true,
      message: "Attendance deleted successfully.",
      ...result,
    });
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode) {
      sendError(res, error);
      return;
    }
    next(error);
  }
};
