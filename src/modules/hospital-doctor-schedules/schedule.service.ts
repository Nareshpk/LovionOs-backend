import { Types } from "mongoose";

import Hospital from "../hospitals/hospital.model";
import Doctor from "../hospital-doctors/doctor.model";
import DoctorSchedule from "./schedule.model";

import { validateBulkSchedulePayload, type BulkSchedulePayload } from "./schedule.validation";

const createError = (message: string, statusCode = 400) => {
  const error = new Error(message) as Error & {
    statusCode: number;
  };

  error.statusCode = statusCode;
  return error;
};

// -----------------------------------------------------
// Get Hospital ID
// -----------------------------------------------------

const getHospitalId = async (ownerId: string) => {
  if (!Types.ObjectId.isValid(ownerId)) {
    throw createError("Invalid authenticated user.", 401);
  }

  const hospital = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  }).select("_id");

  if (!hospital) {
    throw createError("Hospital not found.", 404);
  }

  return hospital._id;
};

// -----------------------------------------------------
// Date Helpers
// -----------------------------------------------------

const getDate = (value: string, endOfDay = false): Date => {
  const date = new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);

  if (Number.isNaN(date.getTime())) {
    throw createError("Invalid schedule date.");
  }

  return date;
};

const getDateString = (date: Date): string => {
  return date.toISOString().slice(0, 10);
};

// -----------------------------------------------------
// Populate Schedule
// -----------------------------------------------------

const populateSchedule = (query: any) => {
  return query
    .populate("doctorId", "firstName lastName doctorCode specialization")
    .populate("departmentId", "departmentName departmentCode");
};

// -----------------------------------------------------
// Create Bulk Schedules
// -----------------------------------------------------

export const createBulkSchedules = async (ownerId: string, payload: BulkSchedulePayload) => {
  const validationError = validateBulkSchedulePayload(payload);

  if (validationError) {
    throw createError(validationError, 400);
  }

  const hospitalId = await getHospitalId(ownerId);

  if (!Types.ObjectId.isValid(payload.doctorId)) {
    throw createError("Invalid doctor ID.");
  }

  const doctor = await Doctor.findOne({
    _id: new Types.ObjectId(payload.doctorId),
    hospitalId,
    status: "ACTIVE",
  }).select("_id departmentId");

  if (!doctor) {
    throw createError("Active doctor not found in this hospital.", 404);
  }

  const effectiveFrom = getDate(payload.effectiveFrom);
  const effectiveTo = getDate(payload.effectiveTo, true);

  const days = payload.days.map((item) => item.dayOfWeek);

  // Check only overlapping ACTIVE schedules.
  const conflicts = await DoctorSchedule.find({
    hospitalId,
    doctorId: doctor._id,
    dayOfWeek: { $in: days },
    status: "ACTIVE",

    // Existing start date <= new end date
    effectiveFrom: {
      $lte: effectiveTo,
    },

    // Existing end date >= new start date
    effectiveTo: {
      $gte: effectiveFrom,
    },
  }).select("dayOfWeek effectiveFrom effectiveTo startTime endTime");

  if (conflicts.length > 0) {
    const conflictDays = [...new Set(conflicts.map((item) => item.dayOfWeek))].join(", ");

    throw createError(
      `An active schedule already exists for: ${conflictDays} in the selected date range. Please choose another date range or edit the existing schedule.`,
      409,
    );
  }

  const documents = payload.days.map((item) => ({
    hospitalId,
    doctorId: doctor._id,
    departmentId: doctor.departmentId,

    dayOfWeek: item.dayOfWeek,

    effectiveFrom,
    effectiveTo,

    startTime: item.startTime,
    endTime: item.endTime,

    slotDurationMinutes: item.slotDurationMinutes,

    breaks: item.breaks || [],

    status: "ACTIVE" as const,
  }));

  let insertedSchedules: any[];

  try {
    insertedSchedules = await DoctorSchedule.insertMany(documents, { ordered: true });
  } catch (error: any) {
    if (error?.code === 11000) {
      console.error("MongoDB Duplicate Schedule Index:", {
        message: error.message,
        keyPattern: error.keyPattern,
        keyValue: error.keyValue,
      });

      throw createError(
        "MongoDB duplicate index conflict. Please check the DoctorSchedule collection indexes.",
        409,
      );
    }

    throw error;
  }

  // Return only the records created in this request.
  const createdIds = insertedSchedules.map((item) => item._id);

  const createdSchedules = await populateSchedule(
    DoctorSchedule.find({
      _id: { $in: createdIds },
    }).sort({
      dayOfWeek: 1,
    }),
  );

  return createdSchedules;
};

// -----------------------------------------------------
// Get All Schedules
// -----------------------------------------------------

export const getSchedules = async (
  ownerId: string,
  filters: {
    page?: number;
    limit?: number;
    doctorId?: string;
    dayOfWeek?: string;
    status?: string;
    from?: string;
    to?: string;
  } = {},
) => {
  const hospitalId = await getHospitalId(ownerId);

  const page = Math.max(1, Number(filters.page) || 1);

  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 10));

  const filter: Record<string, any> = {
    hospitalId,
  };

  if (filters.doctorId) {
    if (!Types.ObjectId.isValid(filters.doctorId)) {
      throw createError("Invalid doctor ID.");
    }

    filter.doctorId = new Types.ObjectId(filters.doctorId);
  }

  if (filters.dayOfWeek) {
    filter.dayOfWeek = filters.dayOfWeek;
  }

  if (filters.status) {
    filter.status = filters.status;
  }

  // Date-range intersection filter
  if (filters.from || filters.to) {
    if (filters.to) {
      filter.effectiveFrom = {
        $lte: getDate(filters.to, true),
      };
    }

    if (filters.from) {
      filter.effectiveTo = {
        $gte: getDate(filters.from),
      };
    }
  }

  const [schedules, totalRecords] = await Promise.all([
    populateSchedule(
      DoctorSchedule.find(filter)
        .sort({
          effectiveFrom: 1,
          dayOfWeek: 1,
          startTime: 1,
        })
        .skip((page - 1) * limit)
        .limit(limit),
    ),

    DoctorSchedule.countDocuments(filter),
  ]);

  return {
    schedules,

    pagination: {
      page,
      limit,
      totalRecords,
      totalPages: Math.ceil(totalRecords / limit) || 1,
    },
  };
};

// -----------------------------------------------------
// Get Schedule By ID
// -----------------------------------------------------

export const getScheduleById = async (ownerId: string, scheduleId: string) => {
  const hospitalId = await getHospitalId(ownerId);

  if (!Types.ObjectId.isValid(scheduleId)) {
    throw createError("Invalid schedule ID.");
  }

  const schedule = await populateSchedule(
    DoctorSchedule.findOne({
      _id: scheduleId,
      hospitalId,
    }),
  );

  if (!schedule) {
    throw createError("Schedule not found.", 404);
  }

  return schedule;
};

// -----------------------------------------------------
// Update Schedule
// -----------------------------------------------------

export const updateSchedule = async (
  ownerId: string,
  scheduleId: string,
  payload: Partial<BulkSchedulePayload["days"][number]> & {
    effectiveFrom?: string;
    effectiveTo?: string;
  },
) => {
  const hospitalId = await getHospitalId(ownerId);

  if (!Types.ObjectId.isValid(scheduleId)) {
    throw createError("Invalid schedule ID.");
  }

  const existing = await DoctorSchedule.findOne({
    _id: scheduleId,
    hospitalId,
  });

  if (!existing) {
    throw createError("Schedule not found.", 404);
  }

  const effectiveFromValue = payload.effectiveFrom ?? getDateString(existing.effectiveFrom);

  const effectiveToValue = payload.effectiveTo ?? getDateString(existing.effectiveTo);

  const next = {
    dayOfWeek: payload.dayOfWeek ?? existing.dayOfWeek,

    startTime: payload.startTime ?? existing.startTime,

    endTime: payload.endTime ?? existing.endTime,

    slotDurationMinutes: payload.slotDurationMinutes ?? existing.slotDurationMinutes,

    breaks: payload.breaks ?? existing.breaks,
  };

  const validation = validateBulkSchedulePayload({
    doctorId: existing.doctorId.toString(),

    effectiveFrom: effectiveFromValue,
    effectiveTo: effectiveToValue,

    days: [next],
  });

  if (validation) {
    throw createError(validation, 400);
  }

  const effectiveFrom = getDate(effectiveFromValue);

  const effectiveTo = getDate(effectiveToValue, true);

  // Check overlap excluding current schedule.
  const conflict = await DoctorSchedule.findOne({
    _id: {
      $ne: existing._id,
    },

    hospitalId,

    doctorId: existing.doctorId,

    dayOfWeek: next.dayOfWeek,

    status: "ACTIVE",

    effectiveFrom: {
      $lte: effectiveTo,
    },

    effectiveTo: {
      $gte: effectiveFrom,
    },
  }).select("_id");

  if (conflict) {
    throw createError("Another active schedule overlaps this date range.", 409);
  }

  existing.dayOfWeek = next.dayOfWeek;
  existing.startTime = next.startTime;
  existing.endTime = next.endTime;
  existing.slotDurationMinutes = next.slotDurationMinutes;
  existing.breaks = next.breaks;

  existing.effectiveFrom = effectiveFrom;
  existing.effectiveTo = effectiveTo;

  await existing.save();

  return getScheduleById(ownerId, scheduleId);
};

// -----------------------------------------------------
// Deactivate Schedule
// -----------------------------------------------------

export const deactivateSchedule = async (ownerId: string, scheduleId: string) => {
  const hospitalId = await getHospitalId(ownerId);

  if (!Types.ObjectId.isValid(scheduleId)) {
    throw createError("Invalid schedule ID.");
  }

  const schedule = await DoctorSchedule.findOneAndUpdate(
    {
      _id: scheduleId,
      hospitalId,
    },
    {
      $set: {
        status: "INACTIVE",
      },
    },
    {
      new: true,
    },
  );

  if (!schedule) {
    throw createError("Schedule not found.", 404);
  }

  return schedule;
};
