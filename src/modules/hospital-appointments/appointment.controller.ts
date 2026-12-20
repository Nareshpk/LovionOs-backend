import { Request, Response, NextFunction } from "express";

import * as appointmentService from "./appointment.service";

import { AppointmentStatus } from "./appointment.model";

import { AuthRequest } from "../../middleware/auth.middleware";

const getOwnerId = (req: AuthRequest): string => {
  const ownerId = req.authUser?.id;

  if (!ownerId) {
    throw new Error("Unauthorized");
  }

  return ownerId;
};

// GET /available-slots
export const getAvailableSlots = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const ownerId = getOwnerId(req);

    const { doctorId, appointmentDate } = req.query;

    if (!doctorId || !appointmentDate) {
      res.status(400).json({
        success: false,
        message: "doctorId and appointmentDate are required",
      });
      return;
    }

    const result = await appointmentService.getAvailableSlots(
      ownerId,
      String(doctorId),
      String(appointmentDate),
    );

    res.status(200).json({
      success: true,
      message: "Available slots fetched successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// POST /
export const createAppointment = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const ownerId = getOwnerId(req);

    const appointment = await appointmentService.createAppointment(ownerId, req.body);

    res.status(201).json({
      success: true,
      message: "Appointment booked successfully",
      data: appointment,
    });
  } catch (error) {
    next(error);
  }
};

// GET /
export const getAppointments = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const ownerId = getOwnerId(req);

    const result = await appointmentService.getAppointments(ownerId, {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: req.query.search?.toString(),
      status: req.query.status?.toString(),
      doctorId: req.query.doctorId?.toString(),
      patientId: req.query.patientId?.toString(),
      from: req.query.from?.toString(),
      to: req.query.to?.toString(),
    });

    res.status(200).json({
      success: true,
      message: "Appointments fetched successfully",
      data: result.appointments,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

// GET /:id
export const getAppointmentById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const ownerId = getOwnerId(req);

    const appointment = await appointmentService.getAppointmentById(ownerId, req.params.id);

    res.status(200).json({
      success: true,
      message: "Appointment fetched successfully",
      data: appointment,
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /:id/status
export const updateAppointmentStatus = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const ownerId = getOwnerId(req);

    const { status, cancellationReason } = req.body;

    const appointment = await appointmentService.updateAppointmentStatus(
      ownerId,
      req.params.id,
      status as AppointmentStatus,
      cancellationReason,
    );

    res.status(200).json({
      success: true,
      message: "Appointment status updated successfully",
      data: appointment,
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /:id/reschedule
export const rescheduleAppointment = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const ownerId = getOwnerId(req);

    const { appointmentDate, startTime } = req.body;

    if (
      !appointmentDate ||
      !/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate) ||
      !startTime ||
      !/^([01]\d|2[0-3]):([0-5]\d)$/.test(startTime)
    ) {
      res.status(400).json({
        success: false,
        message: "Valid appointmentDate and startTime are required",
      });
      return;
    }

    const appointment = await appointmentService.rescheduleAppointment(
      ownerId,
      req.params.id,
      appointmentDate,
      startTime,
    );

    res.status(200).json({
      success: true,
      message: "Appointment rescheduled successfully",
      data: appointment,
    });
  } catch (error) {
    next(error);
  }
};
