import mongoose, { Document, Model, Schema, Types } from "mongoose";

export type PaymentMethod =
  | "cash"
  | "upi"
  | "card"
  | "net_banking"
  | "cheque"
  | "insurance"
  | "other";

export type PaymentType = "collection" | "refund";
export type PaymentRecordStatus = "completed" | "voided";

export interface IPayment extends Document {
  hospitalId: Types.ObjectId;
  billingId: Types.ObjectId;
  patientId: Types.ObjectId;
  receiptNumber: string;
  paymentType: PaymentType;
  status: PaymentRecordStatus;
  amount: number;
  method: PaymentMethod;
  referenceNumber?: string;
  receivedAt: Date;
  notes?: string;
  originalPaymentId?: Types.ObjectId;
  refundedBy?: Types.ObjectId;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    billingId: { type: Schema.Types.ObjectId, ref: "Billing", required: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: "HospitalPatient", required: true, index: true },
    receiptNumber: { type: String, required: true, trim: true },
    paymentType: { type: String, enum: ["collection", "refund"], required: true, default: "collection", index: true },
    status: { type: String, enum: ["completed", "voided"], required: true, default: "completed", index: true },
    amount: { type: Number, required: true, min: 0.01 },
    method: {
      type: String,
      enum: ["cash", "upi", "card", "net_banking", "cheque", "insurance", "other"],
      required: true,
    },
    referenceNumber: { type: String, trim: true, maxlength: 120 },
    receivedAt: { type: Date, required: true, default: Date.now, index: true },
    notes: { type: String, trim: true, maxlength: 1000 },
    originalPaymentId: { type: Schema.Types.ObjectId, ref: "Payment" },
    refundedBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

paymentSchema.index({ hospitalId: 1, receiptNumber: 1 }, { unique: true });
paymentSchema.index({ hospitalId: 1, billingId: 1, receivedAt: -1 });
paymentSchema.index({ hospitalId: 1, patientId: 1, receivedAt: -1 });

const Payment: Model<IPayment> =
  mongoose.models.Payment || mongoose.model<IPayment>("Payment", paymentSchema);

export default Payment;
