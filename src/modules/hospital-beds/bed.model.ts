import mongoose, { Document, Schema, Types } from "mongoose";

export type BedType =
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

export type BedStatus = "AVAILABLE" | "OCCUPIED" | "RESERVED" | "MAINTENANCE";

export interface IHospitalBed extends Document {
  hospitalId: Types.ObjectId;
  wardId: Types.ObjectId;
  roomId: Types.ObjectId;

  bedNumber: string;
  bedCode: string;
  bedType: BedType;

  roomNumber: string;
  floor: string;

  dailyCharge: number;
  status: BedStatus;

  notes?: string;

  createdAt: Date;
  updatedAt: Date;
}

const HospitalBedSchema = new Schema<IHospitalBed>(
  {
    // Hospital reference
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },

    // Ward reference
    wardId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalWard",
      required: true,
      index: true,
    },

    // Room reference - NEW
    roomId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalRoom",
      required: true,
      index: true,
    },

    // Auto-generated Bed Number
    bedNumber: {
      type: String,
      required: true,
      trim: true,
    },

    // Auto-generated Bed Code
    bedCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },

    // Bed Type
    bedType: {
      type: String,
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
      required: true,
    },

    // Keep room number for compatibility
    roomNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },

    // Floor
    floor: {
      type: String,
      required: true,
      trim: true,
    },

    // Daily Charge
    dailyCharge: {
      type: Number,
      min: 0,
      default: 0,
    },

    // Bed Status
    status: {
      type: String,
      enum: ["AVAILABLE", "OCCUPIED", "RESERVED", "MAINTENANCE"],
      default: "AVAILABLE",
      required: true,
    },

    // Notes
    notes: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  },
);

// Unique Bed Code within a Ward
HospitalBedSchema.index(
  {
    hospitalId: 1,
    wardId: 1,
    bedCode: 1,
  },
  {
    unique: true,
    name: "unique_bed_code_per_ward",
  },
);

// Bed listing and status filtering
HospitalBedSchema.index({
  hospitalId: 1,
  wardId: 1,
  status: 1,
  createdAt: -1,
});

// Find beds by Room ID
HospitalBedSchema.index({
  hospitalId: 1,
  wardId: 1,
  roomId: 1,
  status: 1,
});

// Find beds by Room Number
HospitalBedSchema.index({
  hospitalId: 1,
  wardId: 1,
  roomNumber: 1,
});

// Model Registration
const HospitalBed =
  mongoose.models.HospitalBed || mongoose.model<IHospitalBed>("HospitalBed", HospitalBedSchema);

export default HospitalBed;
