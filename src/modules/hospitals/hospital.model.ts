import mongoose, { Document, Schema } from "mongoose";

export interface IHospital extends Document {
  ownerId: mongoose.Types.ObjectId;

  hospitalName: string;
  hospitalCode: string;
  registrationNumber: string;
  hospitalType: string;

  email: string;
  phone: string;
  website?: string;
  logo?: string;

  address: string;
  city: string;
  state: string;
  country: string;
  pincode: string;

  totalBeds: number;
  specialities: string[];

  status: "ACTIVE" | "INACTIVE";

  createdAt: Date;
  updatedAt: Date;
}

const hospitalSchema = new Schema<IHospital>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    hospitalName: {
      type: String,
      required: true,
      trim: true,
    },

    hospitalCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },

    registrationNumber: {
      type: String,
      required: true,
      trim: true,
    },

    hospitalType: {
      type: String,
      required: true,
      enum: ["MULTI_SPECIALITY", "GENERAL", "SPECIALITY", "SUPER_SPECIALITY", "CLINIC"],
      default: "MULTI_SPECIALITY",
    },

    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },

    phone: {
      type: String,
      required: true,
      trim: true,
    },

    website: {
      type: String,
      trim: true,
      default: "",
    },

    logo: {
      type: String,
      default: "",
    },

    address: {
      type: String,
      required: true,
      trim: true,
    },

    city: {
      type: String,
      required: true,
      trim: true,
    },

    state: {
      type: String,
      required: true,
      trim: true,
    },

    country: {
      type: String,
      required: true,
      default: "India",
      trim: true,
    },

    pincode: {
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

    specialities: {
      type: [String],
      default: [],
    },

    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
    },
  },
  {
    timestamps: true,
  },
);

// Owner-specific unique hospital code
hospitalSchema.index({ ownerId: 1, hospitalCode: 1 }, { unique: true });

// Owner-specific unique registration number
hospitalSchema.index({ ownerId: 1, registrationNumber: 1 }, { unique: true });

hospitalSchema.index({ ownerId: 1, hospitalName: 1 });
hospitalSchema.index({ ownerId: 1, status: 1 });

const Hospital = mongoose.models.Hospital || mongoose.model<IHospital>("Hospital", hospitalSchema);

export default Hospital;
