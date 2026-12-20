import mongoose, { Schema, Types, Model } from "mongoose";

const O = Schema.Types.ObjectId;

export type InsuranceProviderStatus = "active" | "inactive";
export type PolicyStatus = "active" | "expired" | "cancelled";
export type ClaimStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "approved"
  | "partially_approved"
  | "rejected"
  | "settled"
  | "cancelled";

const providerSchema = new Schema(
  {
    hospitalId: { type: O, ref: "Hospital", required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true, uppercase: true },
    contactPerson: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    phone: { type: String, trim: true },
    address: { type: String, trim: true },
    website: { type: String, trim: true },
    notes: { type: String, trim: true },
    status: {
      type: String,
      default: "active",
      index: true,
    },
    createdBy: { type: O, ref: "User", required: true },
    updatedBy: { type: O, ref: "User" },
  },
  { timestamps: true },
);

providerSchema.index({ hospitalId: 1, name: 1 }, { unique: true });

const patientPolicySchema = new Schema(
  {
    hospitalId: { type: O, ref: "Hospital", required: true, index: true },
    patientId: { type: O, ref: "Patient", required: true, index: true },
    providerId: {
      type: O,
      ref: "InsuranceProvider",
      required: true,
      index: true,
    },
    policyNumber: { type: String, required: true, trim: true },
    memberId: { type: String, trim: true },
    groupNumber: { type: String, trim: true },
    planName: { type: String, trim: true },
    policyHolderName: { type: String, required: true, trim: true },
    relationshipToPatient: {
      type: String,
      enum: ["self", "spouse", "child", "parent", "other"],
      default: "self",
    },
    coverageAmount: { type: Number, required: true, min: 0 },
    deductibleAmount: { type: Number, default: 0, min: 0 },
    copayAmount: { type: Number, default: 0, min: 0 },
    validFrom: { type: Date, required: true },
    validTo: { type: Date, required: true },
    status: {
      type: String,
      enum: ["active", "expired", "cancelled"],
      default: "active",
      index: true,
    },
    documents: [{ name: String, url: String }],
    notes: { type: String, trim: true },
    createdBy: { type: O, ref: "User", required: true },
    updatedBy: { type: O, ref: "User" },
  },
  { timestamps: true },
);

patientPolicySchema.index({ hospitalId: 1, providerId: 1, policyNumber: 1 }, { unique: true });

const claimSchema = new Schema(
  {
    hospitalId: { type: O, ref: "Hospital", required: true, index: true },
    claimNumber: { type: String, required: true, trim: true, unique: true },
    patientId: { type: O, ref: "Patient", required: true, index: true },
    policyId: { type: O, ref: "PatientInsurancePolicy", required: true, index: true },
    providerId: { type: O, ref: "InsuranceProvider", required: true, index: true },
    invoiceId: { type: O, ref: "Billing" },
    invoiceNumber: { type: String, trim: true },
    claimType: {
      type: String,
      enum: ["cashless", "reimbursement"],
      default: "cashless",
    },
    diagnosis: { type: String, trim: true },
    treatmentDetails: { type: String, trim: true },
    claimedAmount: { type: Number, required: true, min: 0 },
    approvedAmount: { type: Number, default: 0, min: 0 },
    settledAmount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: [
        "draft",
        "submitted",
        "under_review",
        "approved",
        "partially_approved",
        "rejected",
        "settled",
        "cancelled",
      ],
      default: "draft",
      index: true,
    },
    submittedAt: Date,
    reviewedAt: Date,
    settledAt: Date,
    rejectionReason: { type: String, trim: true },
    insurerReference: { type: String, trim: true },
    documents: [{ name: String, url: String }],
    notes: { type: String, trim: true },
    createdBy: { type: O, ref: "User", required: true },
    updatedBy: { type: O, ref: "User" },
  },
  { timestamps: true },
);

claimSchema.index({ hospitalId: 1, createdAt: -1 });
claimSchema.index({ hospitalId: 1, status: 1 });

export interface InsuranceProviderDocument extends mongoose.Document {
  hospitalId: Types.ObjectId;
  name: string;
  code?: string;
  status: InsuranceProviderStatus;
}

export interface PatientInsurancePolicyDocument extends mongoose.Document {
  hospitalId: Types.ObjectId;
  patientId: Types.ObjectId;
  providerId: Types.ObjectId;
  policyNumber: string;
  coverageAmount: number;
  validFrom: Date;
  validTo: Date;
  status: PolicyStatus;
}

export interface InsuranceClaimDocument extends mongoose.Document {
  hospitalId: Types.ObjectId;
  claimNumber: string;
  patientId: Types.ObjectId;
  policyId: Types.ObjectId;
  providerId: Types.ObjectId;
  invoiceId?: Types.ObjectId;
  claimedAmount: number;
  approvedAmount: number;
  settledAmount: number;
  status: ClaimStatus;
}

export const InsuranceProvider: Model<InsuranceProviderDocument> =
  (mongoose.models.InsuranceProvider as Model<InsuranceProviderDocument>) ||
  mongoose.model<InsuranceProviderDocument>("InsuranceProvider", providerSchema);

export const PatientInsurancePolicy: Model<PatientInsurancePolicyDocument> =
  (mongoose.models.PatientInsurancePolicy as Model<PatientInsurancePolicyDocument>) ||
  mongoose.model<PatientInsurancePolicyDocument>("PatientInsurancePolicy", patientPolicySchema);

export const InsuranceClaim: Model<InsuranceClaimDocument> =
  (mongoose.models.InsuranceClaim as Model<InsuranceClaimDocument>) ||
  mongoose.model<InsuranceClaimDocument>("InsuranceClaim", claimSchema);
