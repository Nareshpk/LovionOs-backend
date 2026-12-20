import mongoose, { Schema, type Document, type Model } from "mongoose";
import bcrypt from "bcryptjs";

export const HOSPITAL_USER_ROLES = [
  "HOSPITAL_ADMIN",
  "DOCTOR",
  "NURSE",
  "RECEPTIONIST",
  "PHARMACIST",
  "LAB_TECHNICIAN",
  "BILLING_STAFF",
  "HR_MANAGER",
  "ACCOUNTANT",
  "STAFF",
] as const;

export type HospitalUserRole = (typeof HOSPITAL_USER_ROLES)[number];

export type HospitalUserStatus = "ACTIVE" | "INACTIVE" | "LOCKED";

export type LinkedProfileType = "DOCTOR" | "NURSE" | "STAFF" | "NONE";

export interface IHospitalUser extends Document {
  hospitalId: mongoose.Types.ObjectId;

  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  password: string;

  /**
   * System role.
   * Example: DOCTOR, NURSE, STAFF.
   */
  role: HospitalUserRole;

  /**
   * Custom role from Roles & Permissions module.
   * This determines the user's actual permissions.
   */
  roleId?: mongoose.Types.ObjectId;

  departmentId?: mongoose.Types.ObjectId;

  linkedProfileType: LinkedProfileType;
  linkedProfileId?: mongoose.Types.ObjectId;

  status: HospitalUserStatus;

  lastLoginAt?: Date;
  passwordChangedAt?: Date;

  comparePassword(candidatePassword: string): Promise<boolean>;

  createdAt: Date;
  updatedAt: Date;
}

const hospitalUserSchema = new Schema<IHospitalUser>(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },

    firstName: {
      type: String,
      required: true,
      trim: true,
    },

    lastName: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },

    phone: {
      type: String,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false,
    },

    // Existing system role.
    role: {
      type: String,
      enum: HOSPITAL_USER_ROLES,
      required: true,
    },

    // Custom role assigned from Roles & Permissions.
    roleId: {
      type: Schema.Types.ObjectId,
      ref: "Role",
      default: undefined,
    },

    departmentId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalDepartment",
    },

    linkedProfileType: {
      type: String,
      enum: ["DOCTOR", "NURSE", "STAFF", "NONE"],
      default: "NONE",
    },

    linkedProfileId: {
      type: Schema.Types.ObjectId,
    },

    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE", "LOCKED"],
      default: "ACTIVE",
      index: true,
    },

    lastLoginAt: {
      type: Date,
    },

    passwordChangedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  },
);

/**
 * Unique email per hospital.
 */
hospitalUserSchema.index({ hospitalId: 1, email: 1 }, { unique: true });

/**
 * Find users by system role and status.
 */
hospitalUserSchema.index({
  hospitalId: 1,
  role: 1,
  status: 1,
});

/**
 * Find users by department.
 */
hospitalUserSchema.index({
  hospitalId: 1,
  departmentId: 1,
});

/**
 * Find users assigned to a custom role.
 * Used by role permission notifications and permission refresh.
 */
hospitalUserSchema.index({
  hospitalId: 1,
  roleId: 1,
  status: 1,
});

/**
 * Hash password before saving.
 */
hospitalUserSchema.pre("save", async function () {
  if (!this.isModified("password")) {
    return;
  }

  this.password = await bcrypt.hash(this.password, 12);

  this.passwordChangedAt = new Date();
});

/**
 * Compare login password.
 */
hospitalUserSchema.methods.comparePassword = async function (
  candidatePassword: string,
): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password);
};

const HospitalUser: Model<IHospitalUser> =
  (mongoose.models.HospitalUser as Model<IHospitalUser> | undefined) ||
  mongoose.model<IHospitalUser>("HospitalUser", hospitalUserSchema);

export default HospitalUser;
