import mongoose, { Document, Schema, Types } from "mongoose";

export type DutyShift = "GENERAL" | "MORNING" | "EVENING" | "NIGHT";
export type DutyRosterStatus = "SCHEDULED" | "COMPLETED" | "CANCELLED" | "ABSENT";

export interface IDutyRoster extends Document {
  hospitalId: Types.ObjectId;
  staffId: Types.ObjectId;
  departmentId?: Types.ObjectId;
  dutyDate: string; // YYYY-MM-DD
  shift: DutyShift;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  status: DutyRosterStatus;
  notes?: string;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const dutyRosterSchema = new Schema<IDutyRoster>(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },
    staffId: {
      type: Schema.Types.ObjectId,
      ref: "Staff",
      required: true,
      index: true,
    },
    departmentId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalDepartment",
      default: undefined,
      index: true,
    },
    dutyDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    shift: {
      type: String,
      enum: ["GENERAL", "MORNING", "EVENING", "NIGHT"],
      required: true,
    },
    startTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    endTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    status: {
      type: String,
      enum: ["SCHEDULED", "COMPLETED", "CANCELLED", "ABSENT"],
      default: "SCHEDULED",
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      required: true,
      ref: "User",
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: undefined,
    },
  },
  { timestamps: true }
);

// A staff member can have only one roster entry per shift on a given date.
dutyRosterSchema.index(
  { hospitalId: 1, staffId: 1, dutyDate: 1, shift: 1 },
  { unique: true, name: "unique_staff_duty_shift_per_day" }
);

dutyRosterSchema.index({ hospitalId: 1, dutyDate: 1, departmentId: 1 });
dutyRosterSchema.index({ hospitalId: 1, dutyDate: 1, status: 1 });

const DutyRoster =
  mongoose.models.DutyRoster ||
  mongoose.model<IDutyRoster>("DutyRoster", dutyRosterSchema);

export default DutyRoster;
