import mongoose, { Document, Schema } from "mongoose";

export interface IPurchaseItem {
  medicineId: mongoose.Types.ObjectId;
  medicineName: string;
  batchNumber: string;
  expiryDate: Date;
  quantity: number;
  freeQuantity: number;
  purchasePrice: number;
  sellingPrice: number;
  mrp: number;
  taxRate: number;
  discountAmount: number;
  lineTotal: number;
}

export interface IPurchase extends Document {
  ownerId: mongoose.Types.ObjectId;
  purchaseNumber: string;
  supplierName: string;
  supplierInvoiceNumber?: string;
  purchaseDate: Date;
  items: IPurchaseItem[];

  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  grandTotal: number;
  paidAmount: number;

  paymentStatus: "unpaid" | "partial" | "paid";
  status: "draft" | "received" | "cancelled";

  notes?: string;
  receivedAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

const purchaseItemSchema = new Schema<IPurchaseItem>(
  {
    medicineId: {
      type: Schema.Types.ObjectId,
      ref: "Medicine",
      required: true,
    },

    medicineName: {
      type: String,
      required: true,
      trim: true,
    },

    batchNumber: {
      type: String,
      required: true,
      trim: true,
    },

    expiryDate: {
      type: Date,
      required: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
    },

    freeQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },

    purchasePrice: {
      type: Number,
      required: true,
      min: 0,
    },

    sellingPrice: {
      type: Number,
      required: true,
      min: 0,
    },

    mrp: {
      type: Number,
      required: true,
      min: 0,
    },

    taxRate: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    discountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    lineTotal: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: true },
);

const purchaseSchema = new Schema<IPurchase>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    purchaseNumber: {
      type: String,
      required: true,
      trim: true,
    },

    supplierName: {
      type: String,
      required: true,
      trim: true,
    },

    supplierInvoiceNumber: {
      type: String,
      trim: true,
    },

    purchaseDate: {
      type: Date,
      required: true,
    },

    items: {
      type: [purchaseItemSchema],
      required: true,
      validate: {
        validator: (items: IPurchaseItem[]) => items.length > 0,
        message: "At least one purchase item is required",
      },
    },

    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },

    taxAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    discountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    grandTotal: {
      type: Number,
      required: true,
      min: 0,
    },

    paidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    paymentStatus: {
      type: String,
      enum: ["unpaid", "partial", "paid"],
      default: "unpaid",
    },

    status: {
      type: String,
      enum: ["draft", "received", "cancelled"],
      default: "draft",
    },

    notes: {
      type: String,
      trim: true,
    },

    receivedAt: Date,
  },
  {
    timestamps: true,
  },
);

purchaseSchema.index({ ownerId: 1, purchaseNumber: 1 }, { unique: true });

purchaseSchema.index({ ownerId: 1, purchaseDate: -1 });

const Purchase = mongoose.models.Purchase || mongoose.model<IPurchase>("Purchase", purchaseSchema);

export default Purchase;
