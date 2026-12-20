import mongoose, { Document, Schema, Types } from "mongoose";

export type SalaryComponentType = "FIXED" | "PERCENTAGE";
export type SalaryComponent = {
  name: string;
  type: SalaryComponentType;
  value: number;
  taxable?: boolean;
};

export interface ISalaryStructure extends Document {
  hospitalId: Types.ObjectId;
  staffId: Types.ObjectId;
  departmentId?: Types.ObjectId;
  basicSalary: number;
  allowances: SalaryComponent[];
  deductions: SalaryComponent[];
  pfEnabled: boolean;
  pfPercentage: number;
  esiEnabled: boolean;
  esiPercentage: number;
  paidLeaveEnabled: boolean;
  currency: string;
  effectiveFrom: string;
  status: "ACTIVE" | "INACTIVE";
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const componentSchema = new Schema<SalaryComponent>(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ["FIXED", "PERCENTAGE"], default: "FIXED" },
    value: { type: Number, required: true, min: 0 },
    taxable: { type: Boolean, default: true },
  },
  { _id: false }
);

const salaryStructureSchema = new Schema<ISalaryStructure>(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    staffId: { type: Schema.Types.ObjectId, ref: "Staff", required: true },
    departmentId: { type: Schema.Types.ObjectId, ref: "HospitalDepartment" },
    basicSalary: { type: Number, required: true, min: 0 },
    allowances: { type: [componentSchema], default: [] },
    deductions: { type: [componentSchema], default: [] },
    pfEnabled: { type: Boolean, default: false },
    pfPercentage: { type: Number, default: 12, min: 0, max: 100 },
    esiEnabled: { type: Boolean, default: false },
    esiPercentage: { type: Number, default: 0.75, min: 0, max: 100 },
    paidLeaveEnabled: { type: Boolean, default: true },
    currency: { type: String, default: "INR", trim: true },
    effectiveFrom: { type: String, required: true },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

salaryStructureSchema.index({ hospitalId: 1, staffId: 1, status: 1 });
salaryStructureSchema.index({ hospitalId: 1, staffId: 1, effectiveFrom: -1 });

export default mongoose.models.SalaryStructure ||
  mongoose.model<ISalaryStructure>("SalaryStructure", salaryStructureSchema);
