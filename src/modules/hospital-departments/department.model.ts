import mongoose, { Schema, Document } from "mongoose";

export type DepartmentStatus = "ACTIVE" | "INACTIVE";

export type DepartmentType =
  | "CLINICAL"
  | "NON_CLINICAL"
  | "DIAGNOSTIC"
  | "ADMINISTRATIVE"
  | "SUPPORT";

export interface IHospitalDepartment extends Document {
  hospitalId: mongoose.Types.ObjectId;

  departmentName: string;
  departmentCode: string;
  departmentType: DepartmentType;

  description?: string;
  headOfDepartment?: string;
  phone?: string;
  email?: string;
  location?: string;

  status: DepartmentStatus;

  createdAt: Date;
  updatedAt: Date;
}

const departmentSchema = new Schema<IHospitalDepartment>(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },

    departmentName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    departmentCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 40,
    },

    departmentType: {
      type: String,
      required: true,
    },

    description: {
      type: String,
      trim: true,
      default: "",
    },

    headOfDepartment: {
      type: String,
      trim: true,
      default: "",
    },

    phone: {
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

    location: {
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

// Department code unique within a hospital
departmentSchema.index(
  { hospitalId: 1, departmentCode: 1 },
  {
    unique: true,
    name: "unique_department_code_per_hospital",
  },
);

departmentSchema.index({
  hospitalId: 1,
  status: 1,
  createdAt: -1,
});

const HospitalDepartment =
  mongoose.models.HospitalDepartment ||
  mongoose.model<IHospitalDepartment>("HospitalDepartment", departmentSchema);

export default HospitalDepartment;
