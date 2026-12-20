import mongoose, { Schema, Document } from "mongoose";

export interface IHospitalBranch extends Document {
  hospitalId: mongoose.Types.ObjectId;

  branchName: string;
  branchCode: string;
  registrationNumber?: string;
  contactPerson?: string;

  phone: string;
  alternatePhone?: string;
  email?: string;

  address: string;
  city: string;
  state: string;
  country: string;
  pincode: string;

  totalBeds: number;

  status: "ACTIVE" | "INACTIVE";

  createdAt: Date;
  updatedAt: Date;
}

const hospitalBranchSchema = new Schema<IHospitalBranch>(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },

    branchName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    branchCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 40,
    },

    registrationNumber: {
      type: String,
      trim: true,
      default: "",
    },

    contactPerson: {
      type: String,
      trim: true,
      default: "",
    },

    phone: {
      type: String,
      required: true,
      trim: true,
    },

    alternatePhone: {
      type: String,
      trim: true,
      default: "",
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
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
      trim: true,
      default: "India",
    },

    pincode: {
      type: String,
      required: true,
      trim: true,
      minlength: 6,
      maxlength: 6,
    },

    totalBeds: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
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

// Unique branch code within each hospital
hospitalBranchSchema.index(
  { hospitalId: 1, branchCode: 1 },
  {
    unique: true,
    name: "unique_branch_code_per_hospital",
  },
);

hospitalBranchSchema.index({
  hospitalId: 1,
  status: 1,
  createdAt: -1,
});

const HospitalBranch =
  mongoose.models.HospitalBranch ||
  mongoose.model<IHospitalBranch>("HospitalBranch", hospitalBranchSchema);

export default HospitalBranch;
