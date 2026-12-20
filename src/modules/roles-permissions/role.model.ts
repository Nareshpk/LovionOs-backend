import mongoose, { Schema, Document, Types } from "mongoose";

export type RoleStatus = "active" | "inactive";

export interface IRole extends Document {
  hospitalId: Types.ObjectId;
  departmentId: Types.ObjectId;
  ownerId: Types.ObjectId;
  name: string;
  slug: string;
  description: string;
  permissions: string[];
  isSystem: boolean;
  status: RoleStatus;
  createdAt: Date;
  updatedAt: Date;
}

const roleSchema = new Schema<IRole>(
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
      required: true,
      index: true,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 250,
    },
    permissions: {
      type: [String],
      default: [],
    },
    isSystem: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// A role name must be unique inside one department of a hospital.
roleSchema.index(
  { hospitalId: 1, departmentId: 1, slug: 1 },
  { unique: true, name: "unique_role_per_department" },
);

const Role =
  mongoose.models.Role || mongoose.model<IRole>("Role", roleSchema);

export default Role;
