import mongoose, { Document, Schema, Types } from "mongoose";

export type PayrollStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "PAID";
export type PayrollAttendanceSummary = {
  presentDays: number;
  lateDays: number;
  halfDays: number;
  absentDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  weekOffDays: number;
  payableDays: number;
  workingDays: number;
};

export interface IPayrollLineItem {
  name: string;
  category: "ALLOWANCE" | "DEDUCTION" | "STATUTORY";
  amount: number;
}

export interface IPayroll extends Document {
  hospitalId: Types.ObjectId;
  staffId: Types.ObjectId;
  departmentId?: Types.ObjectId;
  salaryStructureId: Types.ObjectId;
  month: number;
  year: number;
  period: string;
  attendance: PayrollAttendanceSummary;
  basicSalary: number;
  grossEarnings: number;
  totalDeductions: number;
  netSalary: number;
  allowances: IPayrollLineItem[];
  deductions: IPayrollLineItem[];
  status: PayrollStatus;
  submittedAt?: Date;
  approvedAt?: Date;
  approvedBy?: Types.ObjectId;
  rejectedAt?: Date;
  rejectedBy?: Types.ObjectId;
  rejectionReason?: string;
  paidAt?: Date;
  paidBy?: Types.ObjectId;
  paymentMode?: "CASH" | "BANK_TRANSFER" | "UPI" | "CHEQUE" | "OTHER";
  paymentReference?: string;
  notes?: string;
  createdBy?: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const attendanceSchema = new Schema(
  {
    presentDays: { type: Number, default: 0, min: 0 },
    lateDays: { type: Number, default: 0, min: 0 },
    halfDays: { type: Number, default: 0, min: 0 },
    absentDays: { type: Number, default: 0, min: 0 },
    paidLeaveDays: { type: Number, default: 0, min: 0 },
    unpaidLeaveDays: { type: Number, default: 0, min: 0 },
    weekOffDays: { type: Number, default: 0, min: 0 },
    payableDays: { type: Number, default: 0, min: 0 },
    workingDays: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const lineItemSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    category: { type: String, enum: ["ALLOWANCE", "DEDUCTION", "STATUTORY"], required: true },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const payrollSchema = new Schema<IPayroll>(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    staffId: { type: Schema.Types.ObjectId, ref: "Staff", required: true },
    departmentId: { type: Schema.Types.ObjectId, ref: "HospitalDepartment" },
    salaryStructureId: { type: Schema.Types.ObjectId, ref: "SalaryStructure", required: true },
    month: { type: Number, required: true, min: 1, max: 12 },
    year: { type: Number, required: true, min: 2000, max: 2100 },
    period: { type: String, required: true, index: true },
    attendance: { type: attendanceSchema, required: true },
    basicSalary: { type: Number, required: true, min: 0 },
    grossEarnings: { type: Number, required: true, min: 0 },
    totalDeductions: { type: Number, required: true, min: 0 },
    netSalary: { type: Number, required: true, min: 0 },
    allowances: { type: [lineItemSchema], default: [] },
    deductions: { type: [lineItemSchema], default: [] },
    status: { type: String, enum: ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED", "PAID"], default: "DRAFT", index: true },
    submittedAt: Date,
    approvedAt: Date,
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    rejectedAt: Date,
    rejectedBy: { type: Schema.Types.ObjectId, ref: "User" },
    rejectionReason: { type: String, trim: true },
    paidAt: Date,
    paidBy: { type: Schema.Types.ObjectId, ref: "User" },
    paymentMode: { type: String, enum: ["CASH", "BANK_TRANSFER", "UPI", "CHEQUE", "OTHER"] },
    paymentReference: { type: String, trim: true },
    notes: { type: String, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

payrollSchema.index({ hospitalId: 1, staffId: 1, year: 1, month: 1 }, { unique: true });

export default mongoose.models.Payroll || mongoose.model<IPayroll>("Payroll", payrollSchema);
