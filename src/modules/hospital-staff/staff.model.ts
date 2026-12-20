import { Schema, model, Types, Document } from "mongoose";

export type StaffLoginRole =
  | "PHARMACY"
  | "LAB_TECHNICIAN"
  | "RECEPTIONIST"
  | "BILLING"
  | "ACCOUNTANT"
  | "STORE_MANAGER"
  | "HR_MANAGER"
  | "GENERAL_STAFF";

export interface IStaff extends Document {
  hospitalId: Types.ObjectId;
  employeeId: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  gender: "MALE" | "FEMALE" | "OTHER";
  dateOfBirth?: Date;
  email?: string;
  phone: string;
  alternatePhone?: string;
  qualification: string[];
  designation: string;
  departmentId?: Types.ObjectId;
  /** Custom RBAC role assigned to this staff member. */
  roleId?: Types.ObjectId;
  joiningDate?: Date;
  employmentType: "FULL_TIME" | "PART_TIME" | "CONTRACT" | "TEMPORARY";
  shift: "MORNING" | "EVENING" | "NIGHT" | "ROTATIONAL";
  salary?: number;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  status: "ACTIVE" | "INACTIVE" | "ON_LEAVE" | "RESIGNED" | "TERMINATED";
  hasLoginAccess: boolean;
  /** Legacy account classification; custom permissions come from roleId. */
  loginRole?: StaffLoginRole;
  profileImage?: string;
}

const staffSchema = new Schema<IStaff>(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },
    employeeId: { type: String, required: true, unique: true, index: true },
    employeeCode: { type: String, required: true, trim: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    gender: { type: String, enum: ["MALE", "FEMALE", "OTHER"], required: true },
    dateOfBirth: Date,
    email: { type: String, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    alternatePhone: String,
    qualification: { type: [String], default: [] },
    designation: { type: String, required: true, trim: true },
    departmentId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalDepartment",
    },
    roleId: {
      type: Schema.Types.ObjectId,
      ref: "Role",
      index: true,
    },
    joiningDate: Date,
    employmentType: {
      type: String,
      enum: ["FULL_TIME", "PART_TIME", "CONTRACT", "TEMPORARY"],
      default: "FULL_TIME",
    },
    shift: {
      type: String,
      enum: ["MORNING", "EVENING", "NIGHT", "ROTATIONAL"],
      default: "MORNING",
    },
    salary: { type: Number, min: 0 },
    address: String,
    city: String,
    state: String,
    pincode: String,
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE", "ON_LEAVE", "RESIGNED", "TERMINATED"],
      default: "ACTIVE",
    },
    hasLoginAccess: { type: Boolean, default: false },
    loginRole: {
      type: String,
      enum: [
        "PHARMACY",
        "LAB_TECHNICIAN",
        "RECEPTIONIST",
        "BILLING",
        "ACCOUNTANT",
        "STORE_MANAGER",
        "HR_MANAGER",
        "GENERAL_STAFF",
      ],
    },
    profileImage: { type: String, default: "" },
  },
  { timestamps: true },
);

staffSchema.index({ hospitalId: 1, employeeCode: 1 }, { unique: true });

export default model<IStaff>("Staff", staffSchema);
