import mongoose, { Document, Schema, Types } from "mongoose";

export type AttendanceStatus =
  | "PRESENT"
  | "LATE"
  | "HALF_DAY"
  | "ABSENT"
  | "ON_LEAVE"
  | "WEEK_OFF";

export type AttendanceShift = "GENERAL" | "MORNING" | "EVENING" | "NIGHT";

export interface IAttendance extends Document {
  hospitalId: Types.ObjectId;
  staffId: Types.ObjectId;
  departmentId?: Types.ObjectId;
  attendanceDate: string; // YYYY-MM-DD in the hospital's local calendar
  shift: AttendanceShift;
  status: AttendanceStatus;
  checkInAt?: Date;
  checkOutAt?: Date;
  workedMinutes: number;
  notes?: string;
  source: "SELF" | "ADMIN";
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const attendanceSchema = new Schema<IAttendance>(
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
    attendanceDate: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    shift: {
      type: String,
      enum: ["GENERAL", "MORNING", "EVENING", "NIGHT"],
      default: "GENERAL",
      required: true,
    },
    status: {
      type: String,
      enum: ["PRESENT", "LATE", "HALF_DAY", "ABSENT", "ON_LEAVE", "WEEK_OFF"],
      default: "PRESENT",
      required: true,
      index: true,
    },
    checkInAt: { type: Date },
    checkOutAt: { type: Date },
    workedMinutes: { type: Number, min: 0, default: 0 },
    notes: { type: String, trim: true, maxlength: 500, default: "" },
    source: {
      type: String,
      enum: ["SELF", "ADMIN"],
      default: "ADMIN",
      required: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true, versionKey: false },
);

// One attendance record per staff member per calendar date.
attendanceSchema.index(
  { hospitalId: 1, staffId: 1, attendanceDate: 1 },
  { unique: true, name: "unique_staff_attendance_per_day" },
);
attendanceSchema.index({ hospitalId: 1, attendanceDate: -1, status: 1 });

const Attendance =
  mongoose.models.Attendance ||
  mongoose.model<IAttendance>("Attendance", attendanceSchema);

export default Attendance;
