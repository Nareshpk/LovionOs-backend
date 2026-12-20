import mongoose, { Document, Model, Schema, Types } from "mongoose";

export type BillingStatus = "draft" | "issued" | "cancelled";
export type PaymentStatus = "unpaid" | "partially_paid" | "paid" | "refunded";
export type BillingItemType =
  | "consultation"
  | "procedure"
  | "lab"
  | "radiology"
  | "medicine"
  | "room"
  | "other";

export interface IBillingItem {
  itemType: BillingItemType;
  description: string;
  serviceCode?: string;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  taxPercent: number;
  taxableAmount: number;
  taxAmount: number;
  totalAmount: number;
}

export interface IBilling extends Document {
  hospitalId: Types.ObjectId;
  patientId: Types.ObjectId;
  doctorId?: Types.ObjectId;
  invoiceNumber: string;
  invoiceDate: Date;
  dueDate?: Date;
  status: BillingStatus;
  paymentStatus: PaymentStatus;
  items: IBillingItem[];
  subTotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  currency: string;
  notes?: string;
  termsAndConditions?: string;
  patientSnapshot: {
    uhid?: string;
    name: string;
    phone?: string;
  };
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId;
  cancelledAt?: Date;
  cancelledBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const billingItemSchema = new Schema<IBillingItem>(
  {
    itemType: {
      type: String,
      enum: ["consultation", "procedure", "lab", "radiology", "medicine", "room", "other"],
      default: "other",
      required: true,
    },
    description: { type: String, required: true, trim: true, maxlength: 250 },
    serviceCode: { type: String, trim: true, maxlength: 60 },
    quantity: { type: Number, required: true, min: 0.01 },
    unitPrice: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    taxPercent: { type: Number, default: 0, min: 0, max: 100 },
    taxableAmount: { type: Number, required: true, min: 0 },
    taxAmount: { type: Number, required: true, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
  },
  { _id: true }
);

const billingSchema = new Schema<IBilling>(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: "HospitalPatient", required: true, index: true },
    doctorId: { type: Schema.Types.ObjectId, ref: "HospitalDoctor" },
    invoiceNumber: { type: String, required: true, trim: true },
    invoiceDate: { type: Date, required: true, default: Date.now },
    dueDate: { type: Date },
    status: { type: String, enum: ["draft", "issued", "cancelled"], default: "issued", index: true },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "partially_paid", "paid", "refunded"],
      default: "unpaid",
      index: true,
    },
    items: { type: [billingItemSchema], required: true, validate: [(v: unknown[]) => v.length > 0, "At least one billing item is required"] },
    subTotal: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    amountPaid: { type: Number, default: 0, min: 0 },
    balanceDue: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "INR", uppercase: true, trim: true, maxlength: 3 },
    notes: { type: String, trim: true, maxlength: 2000 },
    termsAndConditions: { type: String, trim: true, maxlength: 2000 },
    patientSnapshot: {
      uhid: { type: String, trim: true },
      name: { type: String, required: true, trim: true },
      phone: { type: String, trim: true },
    },
    createdBy: { type: Schema.Types.ObjectId, required: true, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
    cancelledAt: { type: Date },
    cancelledBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

billingSchema.index({ hospitalId:  1, invoiceNumber: 1 }, { unique: true });
billingSchema.index({ hospitalId: 1, invoiceDate: -1 });
billingSchema.index({ hospitalId: 1, patientId: 1, invoiceDate: -1 });

const Billing: Model<IBilling> =
  mongoose.models.Billing || mongoose.model<IBilling>("Billing", billingSchema);

export default Billing;
