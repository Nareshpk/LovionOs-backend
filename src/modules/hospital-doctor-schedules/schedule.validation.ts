import { DAYS, type DayOfWeek, type IScheduleBreak } from "./schedule.model";

export interface DaySchedulePayload {
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  breaks: IScheduleBreak[];
}

export interface BulkSchedulePayload {
  doctorId: string;
  effectiveFrom: string;
  effectiveTo: string;
  days: DaySchedulePayload[];
}

const timeToMinutes = (time: string): number => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

const isValidTime = (value: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

const isValidDate = (value: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)) &&
  new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;

export const validateBulkSchedulePayload = (payload: BulkSchedulePayload): string | null => {
  if (!payload.doctorId || !/^[a-f\d]{24}$/i.test(payload.doctorId)) {
    return "Please select a valid doctor.";
  }

  if (!isValidDate(payload.effectiveFrom) || !isValidDate(payload.effectiveTo)) {
    return "Please provide valid schedule dates.";
  }

  if (payload.effectiveFrom > payload.effectiveTo) {
    return "End date must be after or equal to start date.";
  }

  if (!Array.isArray(payload.days) || payload.days.length === 0) {
    return "Please select at least one working day.";
  }

  const selectedDays = new Set<string>();

  for (const day of payload.days) {
    if (!DAYS.includes(day.dayOfWeek)) {
      return "Invalid working day.";
    }

    if (selectedDays.has(day.dayOfWeek)) {
      return `Duplicate day selected: ${day.dayOfWeek}`;
    }

    selectedDays.add(day.dayOfWeek);

    if (!isValidTime(day.startTime) || !isValidTime(day.endTime)) {
      return `Invalid time for ${day.dayOfWeek}. Use HH:mm format.`;
    }

    const start = timeToMinutes(day.startTime);
    const end = timeToMinutes(day.endTime);

    if (start >= end) {
      return `End time must be after start time for ${day.dayOfWeek}.`;
    }

    if (
      !Number.isInteger(day.slotDurationMinutes) ||
      day.slotDurationMinutes < 5 ||
      day.slotDurationMinutes > 120
    ) {
      return `Slot duration must be between 5 and 120 minutes for ${day.dayOfWeek}.`;
    }

    if (!Array.isArray(day.breaks)) {
      return `Invalid breaks for ${day.dayOfWeek}.`;
    }

    const sortedBreaks = [...day.breaks].sort(
      (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime),
    );

    let previousBreakEnd = start;

    for (const item of sortedBreaks) {
      if (!isValidTime(item.startTime) || !isValidTime(item.endTime)) {
        return `Invalid break time for ${day.dayOfWeek}.`;
      }

      const breakStart = timeToMinutes(item.startTime);
      const breakEnd = timeToMinutes(item.endTime);

      if (breakStart < start || breakEnd > end || breakStart >= breakEnd) {
        return `Break must be within working hours for ${day.dayOfWeek}.`;
      }

      if (breakStart < previousBreakEnd) {
        return `Break times overlap for ${day.dayOfWeek}.`;
      }

      previousBreakEnd = breakEnd;
    }
  }

  return null;
};
