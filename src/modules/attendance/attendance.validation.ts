import { Types } from "mongoose";

export const ATTENDANCE_STATUSES = [
  "PRESENT",
  "LATE",
  "HALF_DAY",
  "ABSENT",
  "ON_LEAVE",
  "WEEK_OFF",
] as const;

export const ATTENDANCE_SHIFTS = [
  "GENERAL",
  "MORNING",
  "EVENING",
  "NIGHT",
] as const;

type ValidationResult<T> = { errors: string[]; value: T };

export interface CheckInInput {
  staffId: string;
  attendanceDate: string;
  shift: (typeof ATTENDANCE_SHIFTS)[number];
  status: "PRESENT" | "LATE";
  notes: string;
}

export interface ManualAttendanceInput {
  staffId: string;
  attendanceDate: string;
  shift: (typeof ATTENDANCE_SHIFTS)[number];
  status: (typeof ATTENDANCE_STATUSES)[number];
  checkInAt?: string;
  checkOutAt?: string;
  notes: string;
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function asObject(body: unknown): Record<string, unknown> {
  return body && typeof body === "object"
    ? (body as Record<string, unknown>)
    : {};
}

function validateCommon(body: unknown) {
  const data = asObject(body);
  const errors: string[] = [];

  const staffId = typeof data.staffId === "string" ? data.staffId.trim() : "";
  const attendanceDate =
    typeof data.attendanceDate === "string" ? data.attendanceDate.trim() : "";
  const shift = typeof data.shift === "string" ? data.shift : "GENERAL";
  const notes = typeof data.notes === "string" ? data.notes.trim() : "";

  if (!Types.ObjectId.isValid(staffId)) errors.push("A valid staffId is required.");
  if (!isValidDateString(attendanceDate)) {
    errors.push("attendanceDate must be a valid YYYY-MM-DD date.");
  }
  if (!ATTENDANCE_SHIFTS.includes(shift as (typeof ATTENDANCE_SHIFTS)[number])) {
    errors.push("Invalid shift.");
  }
  if (notes.length > 500) errors.push("Notes cannot exceed 500 characters.");

  return { data, errors, staffId, attendanceDate, shift, notes };
}

export function validateCheckIn(body: unknown): ValidationResult<CheckInInput> {
  const common = validateCommon(body);
  const status =
    common.data.status === "LATE" ? "LATE" : "PRESENT";

  if (
    common.data.status !== undefined &&
    common.data.status !== "PRESENT" &&
    common.data.status !== "LATE"
  ) {
    common.errors.push("Check-in status must be PRESENT or LATE.");
  }

  return {
    errors: common.errors,
    value: {
      staffId: common.staffId,
      attendanceDate: common.attendanceDate,
      shift: common.shift as CheckInInput["shift"],
      status,
      notes: common.notes,
    },
  };
}

export function validateManualAttendance(
  body: unknown,
): ValidationResult<ManualAttendanceInput> {
  const common = validateCommon(body);
  const status = common.data.status;
  const checkInAt =
    typeof common.data.checkInAt === "string" ? common.data.checkInAt : undefined;
  const checkOutAt =
    typeof common.data.checkOutAt === "string" ? common.data.checkOutAt : undefined;

  if (!ATTENDANCE_STATUSES.includes(status as (typeof ATTENDANCE_STATUSES)[number])) {
    common.errors.push("Invalid attendance status.");
  }
  if (checkInAt && Number.isNaN(Date.parse(checkInAt))) {
    common.errors.push("checkInAt must be a valid date-time.");
  }
  if (checkOutAt && Number.isNaN(Date.parse(checkOutAt))) {
    common.errors.push("checkOutAt must be a valid date-time.");
  }
  if (checkInAt && checkOutAt && Date.parse(checkOutAt) < Date.parse(checkInAt)) {
    common.errors.push("checkOutAt cannot be earlier than checkInAt.");
  }

  return {
    errors: common.errors,
    value: {
      staffId: common.staffId,
      attendanceDate: common.attendanceDate,
      shift: common.shift as ManualAttendanceInput["shift"],
      status: status as ManualAttendanceInput["status"],
      checkInAt,
      checkOutAt,
      notes: common.notes,
    },
  };
}

export function validateCheckOut(body: unknown) {
  const data = asObject(body);
  const errors: string[] = [];
  const checkOutAt =
    typeof data.checkOutAt === "string" ? data.checkOutAt : undefined;
  const notes = typeof data.notes === "string" ? data.notes.trim() : "";

  if (checkOutAt && Number.isNaN(Date.parse(checkOutAt))) {
    errors.push("checkOutAt must be a valid date-time.");
  }
  if (notes.length > 500) errors.push("Notes cannot exceed 500 characters.");

  return { errors, value: { checkOutAt, notes } };
}

export function validateListQuery(query: Record<string, unknown>) {
  const errors: string[] = [];
  const date = typeof query.date === "string" ? query.date : undefined;
  const fromDate = typeof query.fromDate === "string" ? query.fromDate : undefined;
  const toDate = typeof query.toDate === "string" ? query.toDate : undefined;
  const status = typeof query.status === "string" ? query.status : undefined;
  const departmentId =
    typeof query.departmentId === "string" ? query.departmentId : undefined;
  const staffId = typeof query.staffId === "string" ? query.staffId : undefined;

  if (date && !isValidDateString(date)) errors.push("date must be YYYY-MM-DD.");
  if (fromDate && !isValidDateString(fromDate)) {
    errors.push("fromDate must be YYYY-MM-DD.");
  }
  if (toDate && !isValidDateString(toDate)) {
    errors.push("toDate must be YYYY-MM-DD.");
  }
  if (fromDate && toDate && fromDate > toDate) {
    errors.push("fromDate cannot be later than toDate.");
  }
  if (status && !ATTENDANCE_STATUSES.includes(status as (typeof ATTENDANCE_STATUSES)[number])) {
    errors.push("Invalid status filter.");
  }
  if (departmentId && !Types.ObjectId.isValid(departmentId)) {
    errors.push("Invalid departmentId.");
  }
  if (staffId && !Types.ObjectId.isValid(staffId)) {
    errors.push("Invalid staffId.");
  }

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));

  return {
    errors,
    value: { date, fromDate, toDate, status, departmentId, staffId, page, limit },
  };
}
