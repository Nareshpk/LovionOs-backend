import { Schema, model, models, type Document, type Types } from "mongoose";

export const DAYS = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
] as const;

export type DayOfWeek = (typeof DAYS)[number];

export interface IScheduleBreak {
  label: string;
  startTime: string;
  endTime: string;
}

export interface IDoctorSchedule extends Document {
  hospitalId: Types.ObjectId;
  doctorId: Types.ObjectId;
  departmentId?: Types.ObjectId;
  dayOfWeek: DayOfWeek;
  effectiveFrom: Date;
  effectiveTo: Date;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  breaks: IScheduleBreak[];
  status: "ACTIVE" | "INACTIVE";
  createdAt: Date;
  updatedAt: Date;
}

const breakSchema = new Schema<IScheduleBreak>(
  {
    label: {
      type: String,
      trim: true,
      default: "Break",
    },
    startTime: {
      type: String,
      required: true,
    },
    endTime: {
      type: String,
      required: true,
    },
  },
  { _id: false },
);

const scheduleSchema = new Schema<IDoctorSchedule>(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },

    doctorId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalDoctor",
      required: true,
      index: true,
    },

    departmentId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalDepartment",
    },

    dayOfWeek: {
      type: String,
      enum: DAYS,
      required: true,
    },

    effectiveFrom: {
      type: Date,
      required: true,
    },

    effectiveTo: {
      type: Date,
      required: true,
    },

    startTime: {
      type: String,
      required: true,
    },

    endTime: {
      type: String,
      required: true,
    },

    slotDurationMinutes: {
      type: Number,
      required: true,
      min: 5,
      max: 120,
      default: 15,
    },

    breaks: {
      type: [breakSchema],
      default: [],
    },

    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
      index: true,
    },
  },
  { timestamps: true },
);

// Do not use the old unique index on
// { hospitalId, doctorId, dayOfWeek }.
// A doctor can now have schedules on the same weekday
// in different date ranges.

scheduleSchema.index({
  hospitalId: 1,
  doctorId: 1,
  effectiveFrom: 1,
  effectiveTo: 1,
  dayOfWeek: 1,
});

const DoctorSchedule =
  models.DoctorSchedule || model<IDoctorSchedule>("DoctorSchedule", scheduleSchema);

export default DoctorSchedule;
