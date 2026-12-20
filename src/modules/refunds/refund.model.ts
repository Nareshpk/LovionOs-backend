import mongoose, { Document, Model, Schema, Types } from "mongoose";
import type { PaymentMethod } from "../payments/payment.model";

export type RefundStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "completed"
  | "cancelled";

export interface IRefund extends Document {
  hospitalId: Types.ObjectId;
  billingId: Types.ObjectId;
  patientId: Types.ObjectId;
  originalPaymentId: Types.ObjectId;
  paymentRefundId?: Types.ObjectId;
  refundNumber: string;
  amount: number;
  method: PaymentMethod;
  status: RefundStatus;
  reason: string;
  referenceNumber?: string;
  notes?: string;
  rejectionReason?: string;
  requestedAt: Date;
  approvedAt?: Date;
  rejectedAt?: Date;
  completedAt?: Date;
  cancelledAt?: Date;
  requestedBy: Types.ObjectId;
  approvedBy?: Types.ObjectId;
  processedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const refundSchema = new Schema<IRefund>(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    billingId: { type: Schema.Types.ObjectId, ref: "Billing", required: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: "HospitalPatient", required: true, index: true },
    originalPaymentId: { type: Schema.Types.ObjectId, ref: "Payment", required: true, index: true },
    paymentRefundId: { type: Schema.Types.ObjectId, ref: "Payment" },
    refundNumber: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0.01 },
    method: {
      type: String,
      enum: ["cash", "upi", "card", "net_banking", "cheque", "insurance", "other"],
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "completed", "cancelled"],
      default: "pending",
      required: true,
      index: true,
    },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    referenceNumber: { type: String, trim: true, maxlength: 120 },
    notes: { type: String, trim: true, maxlength: 1000 },
    rejectionReason: { type: String, trim: true, maxlength: 500 },
    requestedAt: { type: Date, required: true, default: Date.now },
    approvedAt: { type: Date },
    rejectedAt: { type: Date },
    completedAt: { type: Date },
    cancelledAt: { type: Date },
    requestedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    processedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

refundSchema.index({ hospitalId: 1, refundNumber: 1 }, { unique: true });
refundSchema.index({ hospitalId: 1, status: 1, requestedAt: -1 });
refundSchema.index({ hospitalId: 1, billingId: 1, createdAt: -1 });
refundSchema.index({ hospitalId: 1, originalPaymentId: 1, status: 1 });

const Refund: Model<IRefund> =
  mongoose.models.Refund || mongoose.model<IRefund>("Refund", refundSchema);

export default Refund;
