import { DutyRosterStatus, DutyShift } from "./duty-roster.model";

const shifts: DutyShift[] = ["GENERAL", "MORNING", "EVENING", "NIGHT"];
const statuses: DutyRosterStatus[] = [
  "SCHEDULED",
  "COMPLETED",
  "CANCELLED",
  "ABSENT",
];

export interface CreateDutyRosterInput {
  staffId: string;
  departmentId?: string;
  dutyDate: string;
  shift: DutyShift;
  startTime?: string;
  endTime?: string;
  status?: DutyRosterStatus;
  notes?: string;
}

export type UpdateDutyRosterInput = Partial<CreateDutyRosterInput>;

export interface DutyRosterListQuery {
  date?: string;
  fromDate?: string;
  toDate?: string;
  staffId?: string;
  departmentId?: string;
  shift?: DutyShift;
  status?: DutyRosterStatus;
  page: number;
  limit: number;
}

const isObjectId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

const isDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const isTime = (value: unknown): value is string =>
  typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export function validateCreateDutyRoster(
  body: any
): { valid: boolean; errors: string[]; data?: CreateDutyRosterInput } {
  const errors: string[] = [];

  if (!isObjectId(body?.staffId)) errors.push("Valid staffId is required.");
  if (body?.departmentId !== undefined && body.departmentId !== "" && !isObjectId(body.departmentId)) {
    errors.push("departmentId must be a valid MongoDB ObjectId.");
  }
  if (!isDate(body?.dutyDate)) errors.push("dutyDate must be a valid date in YYYY-MM-DD format.");
  if (!shifts.includes(body?.shift)) errors.push("Valid shift is required.");
  if (body?.startTime !== undefined && body.startTime !== "" && !isTime(body.startTime)) {
    errors.push("startTime must use HH:mm format.");
  }
  if (body?.endTime !== undefined && body.endTime !== "" && !isTime(body.endTime)) {
    errors.push("endTime must use HH:mm format.");
  }
  if (body?.status !== undefined && !statuses.includes(body.status)) {
    errors.push("Invalid duty roster status.");
  }
  if (body?.notes !== undefined && typeof body.notes !== "string") {
    errors.push("notes must be a string.");
  }
  if (typeof body?.notes === "string" && body.notes.length > 1000) {
    errors.push("notes cannot exceed 1000 characters.");
  }

  if (errors.length) return { valid: false, errors };

  return {
    valid: true,
    errors: [],
    data: {
      staffId: body.staffId,
      departmentId: body.departmentId || undefined,
      dutyDate: body.dutyDate,
      shift: body.shift,
      startTime: body.startTime || undefined,
      endTime: body.endTime || undefined,
      status: body.status || "SCHEDULED",
      notes: body.notes?.trim() || "",
    },
  };
}

export function validateUpdateDutyRoster(
  body: any
): { valid: boolean; errors: string[]; data?: UpdateDutyRosterInput } {
  const errors: string[] = [];
  const data: UpdateDutyRosterInput = {};

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { valid: false, errors: ["Request body must be an object."] };
  }

  if (body.staffId !== undefined) {
    if (!isObjectId(body.staffId)) errors.push("staffId must be a valid MongoDB ObjectId.");
    else data.staffId = body.staffId;
  }
  if (body.departmentId !== undefined) {
    if (body.departmentId !== "" && body.departmentId !== null && !isObjectId(body.departmentId)) {
      errors.push("departmentId must be a valid MongoDB ObjectId.");
    } else {
      data.departmentId = body.departmentId || undefined;
    }
  }
  if (body.dutyDate !== undefined) {
    if (!isDate(body.dutyDate)) errors.push("dutyDate must be a valid date in YYYY-MM-DD format.");
    else data.dutyDate = body.dutyDate;
  }
  if (body.shift !== undefined) {
    if (!shifts.includes(body.shift)) errors.push("Invalid shift.");
    else data.shift = body.shift;
  }
  if (body.startTime !== undefined) {
    if (!isTime(body.startTime)) errors.push("startTime must use HH:mm format.");
    else data.startTime = body.startTime;
  }
  if (body.endTime !== undefined) {
    if (!isTime(body.endTime)) errors.push("endTime must use HH:mm format.");
    else data.endTime = body.endTime;
  }
  if (body.status !== undefined) {
    if (!statuses.includes(body.status)) errors.push("Invalid duty roster status.");
    else data.status = body.status;
  }
  if (body.notes !== undefined) {
    if (typeof body.notes !== "string") errors.push("notes must be a string.");
    else if (body.notes.length > 1000) errors.push("notes cannot exceed 1000 characters.");
    else data.notes = body.notes.trim();
  }

  if (errors.length) return { valid: false, errors };
  if (Object.keys(data).length === 0) {
    return { valid: false, errors: ["At least one field is required to update."] };
  }

  return { valid: true, errors: [], data };
}

export function validateDutyRosterListQuery(query: any): {
  valid: boolean;
  errors: string[];
  data?: DutyRosterListQuery;
} {
  const errors: string[] = [];
  const page = Math.max(1, Number.parseInt(query.page || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit || "10", 10) || 10));

  if (query.date && !isDate(query.date)) errors.push("date must use YYYY-MM-DD format.");
  if (query.fromDate && !isDate(query.fromDate)) errors.push("fromDate must use YYYY-MM-DD format.");
  if (query.toDate && !isDate(query.toDate)) errors.push("toDate must use YYYY-MM-DD format.");
  if (query.fromDate && query.toDate && query.fromDate > query.toDate) {
    errors.push("fromDate cannot be after toDate.");
  }
  if (query.staffId && !isObjectId(query.staffId)) errors.push("staffId must be a valid MongoDB ObjectId.");
  if (query.departmentId && !isObjectId(query.departmentId)) {
    errors.push("departmentId must be a valid MongoDB ObjectId.");
  }
  if (query.shift && !shifts.includes(query.shift)) errors.push("Invalid shift filter.");
  if (query.status && !statuses.includes(query.status)) errors.push("Invalid status filter.");

  if (errors.length) return { valid: false, errors };

  return {
    valid: true,
    errors: [],
    data: {
      date: query.date,
      fromDate: query.fromDate,
      toDate: query.toDate,
      staffId: query.staffId,
      departmentId: query.departmentId,
      shift: query.shift,
      status: query.status,
      page,
      limit,
    },
  };
}
