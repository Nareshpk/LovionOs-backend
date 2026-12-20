import mongoose, { Schema, Document } from "mongoose";

export type WardStatus = "ACTIVE" | "INACTIVE";

export type WardType =
  | "GENERAL"
  | "PRIVATE"
  | "SEMI_PRIVATE"
  | "ICU"
  | "NICU"
  | "PICU"
  | "EMERGENCY"
  | "MATERNITY"
  | "ISOLATION"
  | "SPECIALITY";

export interface IHospitalWard extends Document {
  hospitalId: mongoose.Types.ObjectId;
  departmentId?: mongoose.Types.ObjectId;

  wardName: string;
  wardCode: string;
  wardType: WardType;
  floor: string;

  totalBeds: number;
  description?: string;
  nurseInCharge?: string;
  phone?: string;

  status: WardStatus;

  createdAt: Date;
  updatedAt: Date;
}

const wardSchema = new Schema<IHospitalWard>(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },

    departmentId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalDepartment",
      default: null,
    },

    wardName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    wardCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 40,
    },

    wardType: {
      type: String,
      required: true,
      enum: [
        "GENERAL",
        "PRIVATE",
        "SEMI_PRIVATE",
        "ICU",
        "NICU",
        "PICU",
        "EMERGENCY",
        "MATERNITY",
        "ISOLATION",
        "SPECIALITY",
      ],
    },

    floor: {
      type: String,
      required: true,
      trim: true,
    },

    totalBeds: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    description: {
      type: String,
      trim: true,
      default: "",
    },

    nurseInCharge: {
      type: String,
      trim: true,
      default: "",
    },

    phone: {
      type: String,
      trim: true,
      default: "",
    },

    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// Ward code unique within a hospital
wardSchema.index(
  { hospitalId: 1, wardCode: 1 },
  {
    unique: true,
    name: "unique_ward_code_per_hospital",
  },
);

wardSchema.index({
  hospitalId: 1,
  status: 1,
  createdAt: -1,
});

const HospitalWard =
  mongoose.models.HospitalWard || mongoose.model<IHospitalWard>("HospitalWard", wardSchema);

export default HospitalWard;
