import mongoose, { Document, Schema, Types } from "mongoose";

export const CONSULTATION_STATUSES = [
  "DRAFT",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
] as const;

export type ConsultationStatus = (typeof CONSULTATION_STATUSES)[number];

export interface IConsultationVitals {
  bloodPressureSystolic?: number;
  bloodPressureDiastolic?: number;
  pulse?: number;
  temperature?: number;
  temperatureUnit?: "C" | "F";
  spo2?: number;
  respiratoryRate?: number;
  height?: number;
  weight?: number;
  bmi?: number;
}

export interface IConsultation extends Document {
  hospitalId: Types.ObjectId;
  appointmentId: Types.ObjectId;
  patientId: Types.ObjectId;
  doctorId: Types.ObjectId;
  departmentId?: Types.ObjectId;
  consultationDate: Date;
  vitals?: IConsultationVitals;
  chiefComplaint: string;
  symptoms?: string[];
  clinicalExamination?: string;
  diagnosis: string[];
  doctorNotes?: string;
  treatmentPlan?: string;
  followUpDate?: Date;
  status: ConsultationStatus;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const consultationVitalsSchema = new Schema<IConsultationVitals>(
  {
    bloodPressureSystolic: { type: Number, min: 0, max: 300 },
    bloodPressureDiastolic: { type: Number, min: 0, max: 200 },
    pulse: { type: Number, min: 0, max: 300 },
    temperature: { type: Number, min: 0, max: 50 },
    temperatureUnit: { type: String, enum: ["C", "F"], default: "C" },
    spo2: { type: Number, min: 0, max: 100 },
    respiratoryRate: { type: Number, min: 0, max: 100 },
    height: { type: Number, min: 0, max: 300 },
    weight: { type: Number, min: 0, max: 500 },
    bmi: { type: Number, min: 0, max: 150 },
  },
  { _id: false }
);

const consultationSchema = new Schema<IConsultation>(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },
    appointmentId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalAppointment",
      required: true,
      index: true,
    },
    patientId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalPatient",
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
    consultationDate: { type: Date, required: true, default: Date.now },
    vitals: { type: consultationVitalsSchema, default: undefined },
    chiefComplaint: { type: String, required: true, trim: true, maxlength: 2000 },
    symptoms: [{ type: String, trim: true, maxlength: 300 }],
    clinicalExamination: { type: String, trim: true, maxlength: 5000 },
    diagnosis: [{ type: String, trim: true, maxlength: 500 }],
    doctorNotes: { type: String, trim: true, maxlength: 10000 },
    treatmentPlan: { type: String, trim: true, maxlength: 5000 },
    followUpDate: { type: Date },
    status: {
      type: String,
      enum: CONSULTATION_STATUSES,
      default: "DRAFT",
      index: true,
    },
    createdBy: { type: Schema.Types.ObjectId, required: true, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

// One OPD consultation per appointment.
consultationSchema.index({ hospitalId: 1, appointmentId: 1 }, { unique: true });
consultationSchema.index({ hospitalId: 1, consultationDate: -1 });
consultationSchema.index({ hospitalId: 1, patientId: 1, consultationDate: -1 });

export default mongoose.models.HospitalConsultation ||
  mongoose.model<IConsultation>("HospitalConsultation", consultationSchema);
