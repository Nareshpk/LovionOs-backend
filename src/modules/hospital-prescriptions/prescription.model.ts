import mongoose, { Document, Schema, Types } from "mongoose";

export type PrescriptionStatus = "DRAFT" | "ACTIVE" | "COMPLETED" | "CANCELLED";

export type FoodTiming = "BEFORE_FOOD" | "AFTER_FOOD" | "WITH_FOOD" | "ANY_TIME";

export interface IPrescriptionMedicine {
  medicineId?: Types.ObjectId;
  medicineName: string;
  genericName?: string;
  strength?: string;
  dosage: string;
  route?: string;
  frequency: string;
  durationDays: number;
  quantity: number;
  foodTiming: FoodTiming;
  instructions?: string;
}

export interface IPrescription extends Document {
  hospitalId: Types.ObjectId;
  consultationId: Types.ObjectId;
  patientId: Types.ObjectId;
  doctorId: Types.ObjectId;
  prescriptionNumber: string;
  prescriptionDate: Date;
  diagnosis?: string[];
  medicines: IPrescriptionMedicine[];
  generalInstructions?: string;
  followUpDate?: Date;
  status: PrescriptionStatus;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const prescriptionMedicineSchema = new Schema<IPrescriptionMedicine>(
  {
    medicineId: {
      type: Schema.Types.ObjectId,
      ref: "Medicine",
    },
    medicineName: {
      type: String,
      required: true,
      trim: true,
    },
    genericName: {
      type: String,
      trim: true,
    },
    strength: {
      type: String,
      trim: true,
    },
    dosage: {
      type: String,
      required: true,
      trim: true,
    },
    route: {
      type: String,
      trim: true,
      default: "ORAL",
    },
    frequency: {
      type: String,
      required: true,
      trim: true,
    },
    durationDays: {
      type: Number,
      required: true,
      min: 1,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    foodTiming: {
      type: String,
      enum: ["BEFORE_FOOD", "AFTER_FOOD", "WITH_FOOD", "ANY_TIME"],
      default: "ANY_TIME",
    },
    instructions: {
      type: String,
      trim: true,
    },
  },
  { _id: true },
);

const prescriptionSchema = new Schema<IPrescription>(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },
    consultationId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalConsultation",
      required: true,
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
    prescriptionNumber: {
      type: String,
      required: true,
      trim: true,
    },
    prescriptionDate: {
      type: Date,
      default: Date.now,
      required: true,
    },
    diagnosis: {
      type: [String],
      default: [],
    },
    medicines: {
      type: [prescriptionMedicineSchema],
      required: true,
      validate: {
        validator: (value: IPrescriptionMedicine[]) => Array.isArray(value) && value.length > 0,
        message: "At least one medicine is required",
      },
    },
    generalInstructions: {
      type: String,
      trim: true,
    },
    followUpDate: {
      type: Date,
    },
    status: {
      type: String,
      enum: ["DRAFT", "ACTIVE", "COMPLETED", "CANCELLED"],
      default: "ACTIVE",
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
    versionKey: false,
  },
);

prescriptionSchema.index({ hospitalId: 1, prescriptionNumber: 1 }, { unique: true });

prescriptionSchema.index({
  hospitalId: 1,
  patientId: 1,
  prescriptionDate: -1,
});

prescriptionSchema.index({
  hospitalId: 1,
  consultationId: 1,
});

const Prescription =
  mongoose.models.HospitalPrescription ||
  mongoose.model<IPrescription>("HospitalPrescription", prescriptionSchema);

export default Prescription;
