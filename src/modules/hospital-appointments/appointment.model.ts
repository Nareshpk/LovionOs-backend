import mongoose, { Document, Schema, Types } from "mongoose";

export enum AppointmentType {
  NEW = "NEW",
  FOLLOW_UP = "FOLLOW_UP",
}

export enum AppointmentStatus {
  BOOKED = "BOOKED",
  CONFIRMED = "CONFIRMED",
  CHECKED_IN = "CHECKED_IN",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
  NO_SHOW = "NO_SHOW",
}

export interface IAppointment extends Document {
  hospitalId: Types.ObjectId;
  patientId: Types.ObjectId;
  doctorId: Types.ObjectId;
  departmentId: Types.ObjectId;

  appointmentNumber: string;
  tokenNumber: number;

  appointmentDate: Date;
  startTime: string;
  endTime: string;

  appointmentType: AppointmentType;
  status: AppointmentStatus;

  reason?: string;
  notes?: string;
  cancellationReason?: string;

  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;

  createdAt: Date;
  updatedAt: Date;
}

const appointmentSchema = new Schema<IAppointment>(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },

    patientId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalPatient",
      required: true,
    },

    doctorId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalDoctor",
      required: true,
    },

    departmentId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalDepartment",
      required: true,
    },

    appointmentNumber: {
      type: String,
      required: true,
    },

    tokenNumber: {
      type: Number,
      required: true,
      min: 1,
    },

    appointmentDate: {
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

    appointmentType: {
      type: String,
      enum: Object.values(AppointmentType),
      default: AppointmentType.NEW,
    },

    status: {
      type: String,
      enum: Object.values(AppointmentStatus),
      default: AppointmentStatus.BOOKED,
    },

    reason: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
    },

    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    createdBy: {
      type: Schema.Types.ObjectId,
      required: true,
    },

    updatedBy: {
      type: Schema.Types.ObjectId,
    },
  },
  {
    timestamps: true,
  },
);

appointmentSchema.index({
  hospitalId: 1,
  appointmentDate: 1,
});

appointmentSchema.index({
  hospitalId: 1,
  doctorId: 1,
  appointmentDate: 1,
  startTime: 1,
});

appointmentSchema.index({
  hospitalId: 1,
  patientId: 1,
  appointmentDate: -1,
});

const Appointment =
  mongoose.models.HospitalAppointment ||
  mongoose.model<IAppointment>("HospitalAppointment", appointmentSchema);

export default Appointment;
