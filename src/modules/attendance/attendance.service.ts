import { Types } from "mongoose";
import Attendance, { AttendanceShift, AttendanceStatus } from "./attendance.model";
import Hospital from "../hospitals/hospital.model";

import { CheckInInput, ManualAttendanceInput } from "./attendance.validation";
import Staff from "../hospital-staff/staff.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";

function httpError(message: string, statusCode = 400) {
  const error = new Error(message) as Error & { statusCode: number };
  error.statusCode = statusCode;
  return error;
}

async function getHospital(ownerId: string) {
  if (!Types.ObjectId.isValid(ownerId)) {
    throw httpError("Invalid authenticated user.", 401);
  }

  const hospital = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  }).select("_id");

  if (!hospital) throw httpError("Hospital not found for this user.", 404);
  return hospital;
}

async function ensureStaffBelongsToHospital(staffId: string, hospitalId: Types.ObjectId) {
  if (!Types.ObjectId.isValid(staffId)) {
    throw httpError("Invalid staff ID.");
  }

  // Assumes the existing Staff model has hospitalId.
  // Update this import/query if your staff module uses a different model path or field.
  const staff = await Staff.findOne({
    _id: new Types.ObjectId(staffId),
    hospitalId,
  }).select("_id departmentId");

  if (!staff) {
    throw httpError("Staff member not found in this hospital.", 404);
  }

  return staff;
}

function calculateWorkedMinutes(checkInAt?: Date, checkOutAt?: Date) {
  if (!checkInAt || !checkOutAt) return 0;
  return Math.max(0, Math.floor((checkOutAt.getTime() - checkInAt.getTime()) / 60000));
}

function dateFilter(query: { date?: string; fromDate?: string; toDate?: string }) {
  if (query.date) return { attendanceDate: query.date };
  if (query.fromDate || query.toDate) {
    const attendanceDate: Record<string, string> = {};
    if (query.fromDate) attendanceDate.$gte = query.fromDate;
    if (query.toDate) attendanceDate.$lte = query.toDate;
    return { attendanceDate };
  }
  return {};
}

export async function checkIn(ownerId: string, actorId: string, input: CheckInInput) {
  const hospital = await getHospital(ownerId);
  const staff = await ensureStaffBelongsToHospital(input.staffId, hospital._id);

  const existing = await Attendance.findOne({
    hospitalId: hospital._id,
    staffId: staff._id,
    attendanceDate: input.attendanceDate,
  });

  if (existing) {
    throw httpError("Attendance already exists for this staff member and date.", 409);
  }

  const now = new Date();
  const attendance = await Attendance.create({
    hospitalId: hospital._id,
    staffId: staff._id,
    departmentId: staff.departmentId,
    attendanceDate: input.attendanceDate,
    shift: input.shift as AttendanceShift,
    status: input.status as AttendanceStatus,
    checkInAt: now,
    workedMinutes: 0,
    notes: input.notes,
    source: "SELF",
    createdBy: new Types.ObjectId(actorId),
  });

  await notifyModuleEventSafely({
    hospitalId: String(hospital._id),
    module: "STAFF_ATTENDANCE",
    event: "ATTENDANCE",
    recordId: String(attendance._id),
    senderId: actorId,
    senderType: "HOSPITAL_USER",
    title: "Staff Checked In",
    message: `Attendance recorded for ${String(attendance.staffId)}.`,
    priority: "MEDIUM",
    actionUrl: "/dashboard/hospital/attendance",
    assignedStaffIds: [String(attendance.staffId)],
    metadata: {
      staffId: String(attendance.staffId),
      attendanceDate: String(attendance.attendanceDate),
      status: attendance.status,
    },
  });

  return attendance;
}

export async function checkOut(
  ownerId: string,
  actorId: string,
  attendanceId: string,
  input: { checkOutAt?: string; notes: string },
) {
  if (!Types.ObjectId.isValid(attendanceId)) {
    throw httpError("Invalid attendance ID.");
  }

  const hospital = await getHospital(ownerId);
  const attendance = await Attendance.findOne({
    _id: attendanceId,
    hospitalId: hospital._id,
  });

  if (!attendance) throw httpError("Attendance record not found.", 404);
  if (!attendance.checkInAt) {
    throw httpError("Cannot check out before check in.");
  }
  if (attendance.checkOutAt) {
    throw httpError("Staff member has already checked out.", 409);
  }

  const checkOutAt = input.checkOutAt ? new Date(input.checkOutAt) : new Date();
  if (checkOutAt < attendance.checkInAt) {
    throw httpError("Check-out time cannot be earlier than check-in time.");
  }

  attendance.checkOutAt = checkOutAt;
  attendance.workedMinutes = calculateWorkedMinutes(attendance.checkInAt, attendance.checkOutAt);
  if (input.notes) attendance.notes = input.notes;
  attendance.updatedBy = new Types.ObjectId(actorId);

  await attendance.save();
  await notifyModuleEventSafely({
    hospitalId: String(hospital._id),
    module: "STAFF_ATTENDANCE",
    event: "ATTENDANCE",
    recordId: String(attendance._id),
    senderId: actorId,
    senderType: "HOSPITAL_USER",
    title: "Staff Checked Out",
    message: `Check-out recorded for staff ${String(attendance.staffId)}.`,
    priority: "MEDIUM",
    actionUrl: "/dashboard/hospital/attendance",
    assignedStaffIds: [String(attendance.staffId)],
    metadata: { staffId: String(attendance.staffId), status: attendance.status },
  });
  return attendance;
}

export async function createManualAttendance(
  ownerId: string,
  actorId: string,
  input: ManualAttendanceInput,
) {
  const hospital = await getHospital(ownerId);
  const staff = await ensureStaffBelongsToHospital(input.staffId, hospital._id);

  const checkInAt = input.checkInAt ? new Date(input.checkInAt) : undefined;
  const checkOutAt = input.checkOutAt ? new Date(input.checkOutAt) : undefined;

  if (checkInAt && checkOutAt && checkOutAt < checkInAt) {
    throw httpError("Check-out time cannot be earlier than check-in time.");
  }

  const record = await Attendance.findOneAndUpdate(
    {
      hospitalId: hospital._id,
      staffId: staff._id,
      attendanceDate: input.attendanceDate,
    },
    {
      $set: {
        departmentId: staff.departmentId,
        shift: input.shift,
        status: input.status,
        checkInAt,
        checkOutAt,
        workedMinutes: calculateWorkedMinutes(checkInAt, checkOutAt),
        notes: input.notes,
        source: "ADMIN",
        updatedBy: new Types.ObjectId(actorId),
      },
      $setOnInsert: {
        hospitalId: hospital._id,
        staffId: staff._id,
        attendanceDate: input.attendanceDate,
        createdBy: new Types.ObjectId(actorId),
      },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );

  return record;
}

export async function listAttendance(
  ownerId: string,
  filters: {
    date?: string;
    fromDate?: string;
    toDate?: string;
    status?: string;
    departmentId?: string;
    staffId?: string;
    page: number;
    limit: number;
  },
) {
  const hospital = await getHospital(ownerId);
  const filter: Record<string, unknown> = {
    hospitalId: hospital._id,
    ...dateFilter(filters),
  };

  if (filters.status) filter.status = filters.status;
  if (filters.departmentId) filter.departmentId = new Types.ObjectId(filters.departmentId);
  if (filters.staffId) filter.staffId = new Types.ObjectId(filters.staffId);

  const skip = (filters.page - 1) * filters.limit;
  const [items, total] = await Promise.all([
    Attendance.find(filter)
      .sort({ attendanceDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(filters.limit)
      .lean(),
    Attendance.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  };
}

export async function getAttendanceSummary(
  ownerId: string,
  query: { date?: string; fromDate?: string; toDate?: string },
) {
  const hospital = await getHospital(ownerId);
  const match: Record<string, unknown> = {
    hospitalId: hospital._id,
    ...dateFilter(query),
  };

  const [counts, worked] = await Promise.all([
    Attendance.aggregate([{ $match: match }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Attendance.aggregate([
      { $match: match },
      { $group: { _id: null, totalWorkedMinutes: { $sum: "$workedMinutes" } } },
    ]),
  ]);

  const summary: Record<string, number> = {
    total: 0,
    present: 0,
    late: 0,
    halfDay: 0,
    absent: 0,
    onLeave: 0,
    weekOff: 0,
    totalWorkedMinutes: worked[0]?.totalWorkedMinutes || 0,
  };

  for (const item of counts) {
    summary.total += item.count;
    const keyMap: Record<string, string> = {
      PRESENT: "present",
      LATE: "late",
      HALF_DAY: "halfDay",
      ABSENT: "absent",
      ON_LEAVE: "onLeave",
      WEEK_OFF: "weekOff",
    };
    summary[keyMap[item._id] || item._id] = item.count;
  }

  return summary;
}

export async function updateAttendance(
  ownerId: string,
  actorId: string,
  attendanceId: string,
  input: ManualAttendanceInput,
) {
  if (!Types.ObjectId.isValid(attendanceId)) {
    throw httpError("Invalid attendance ID.");
  }

  const hospital = await getHospital(ownerId);
  const staff = await ensureStaffBelongsToHospital(input.staffId, hospital._id);
  const checkInAt = input.checkInAt ? new Date(input.checkInAt) : undefined;
  const checkOutAt = input.checkOutAt ? new Date(input.checkOutAt) : undefined;

  if (checkInAt && checkOutAt && checkOutAt < checkInAt) {
    throw httpError("Check-out time cannot be earlier than check-in time.");
  }

  const attendance = await Attendance.findOne({
    _id: attendanceId,
    hospitalId: hospital._id,
  });
  if (!attendance) throw httpError("Attendance record not found.", 404);

  attendance.staffId = staff._id;
  attendance.departmentId = staff.departmentId;
  attendance.attendanceDate = input.attendanceDate;
  attendance.shift = input.shift;
  attendance.status = input.status;
  attendance.checkInAt = checkInAt;
  attendance.checkOutAt = checkOutAt;
  attendance.workedMinutes = calculateWorkedMinutes(checkInAt, checkOutAt);
  attendance.notes = input.notes;
  attendance.source = "ADMIN";
  attendance.updatedBy = new Types.ObjectId(actorId);

  await attendance.save();
  await notifyModuleEventSafely({
    hospitalId: String(hospital._id),
    module: "STAFF_ATTENDANCE",
    event: "ATTENDANCE",
    recordId: String(attendance._id),
    senderId: actorId,
    senderType: "HOSPITAL_USER",
    title: "Attendance Updated",
    message: `Attendance for staff ${String(attendance.staffId)} was updated.`,
    priority: "MEDIUM",
    actionUrl: "/dashboard/hospital/attendance",
    assignedStaffIds: [String(attendance.staffId)],
    metadata: { staffId: String(attendance.staffId), status: attendance.status },
  });
  return attendance;
}

export async function deleteAttendance(ownerId: string, attendanceId: string) {
  if (!Types.ObjectId.isValid(attendanceId)) {
    throw httpError("Invalid attendance ID.");
  }

  const hospital = await getHospital(ownerId);
  const deleted = await Attendance.findOneAndDelete({
    _id: attendanceId,
    hospitalId: hospital._id,
  });

  if (!deleted) throw httpError("Attendance record not found.", 404);

  await notifyModuleEventSafely({
    hospitalId: String(hospital._id),
    module: "STAFF_ATTENDANCE",
    event: "DELETE",
    recordId: attendanceId,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Attendance Deleted",
    message: "An attendance record was deleted.",
    priority: "MEDIUM",
    actionUrl: "/dashboard/hospital/attendance",
    assignedStaffIds: [String(deleted.staffId)],
    metadata: { staffId: String(deleted.staffId), attendanceDate: String(deleted.attendanceDate) },
  });

  return { id: attendanceId };
}
