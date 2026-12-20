import { Request, Response, NextFunction } from "express";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const validateCreateAppointment = (req: Request, res: Response, next: NextFunction) => {
  const { patientId, doctorId, departmentId, appointmentDate, startTime, appointmentType } =
    req.body;

  const errors: string[] = [];

  if (!patientId || !objectIdRegex.test(patientId)) {
    errors.push("Valid patientId is required");
  }

  if (!doctorId || !objectIdRegex.test(doctorId)) {
    errors.push("Valid doctorId is required");
  }

  if (!departmentId || !objectIdRegex.test(departmentId)) {
    errors.push("Valid departmentId is required");
  }

  if (
    !appointmentDate ||
    !dateRegex.test(appointmentDate) ||
    Number.isNaN(Date.parse(`${appointmentDate}T00:00:00`))
  ) {
    errors.push("Valid appointmentDate (YYYY-MM-DD) is required");
  }

  if (!startTime || !timeRegex.test(startTime)) {
    errors.push("Valid startTime (HH:mm) is required");
  }

  if (appointmentType && !["NEW", "FOLLOW_UP"].includes(appointmentType)) {
    errors.push("appointmentType must be NEW or FOLLOW_UP");
  }

  if (errors.length > 0) {
    res.status(400).json({
      success: false,
      message: "Validation failed",
      errors,
    });
    return;
  }

  next();
};

export const validateAppointmentStatus = (req: Request, res: Response, next: NextFunction) => {
  const allowedStatuses = [
    "BOOKED",
    "CONFIRMED",
    "CHECKED_IN",
    "COMPLETED",
    "CANCELLED",
    "NO_SHOW",
  ];

  if (!allowedStatuses.includes(req.body.status)) {
    res.status(400).json({
      success: false,
      message: "Invalid appointment status",
    });
    return;
  }

  next();
};
