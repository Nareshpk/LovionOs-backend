import mongoose, { Document, Schema } from "mongoose";

export interface IMedicine extends Document {
  ownerId: mongoose.Types.ObjectId;

  name: string;
  genericName?: string;
  brand?: string;
  category: string;

  batchNumber: string;
  barcode?: string;
  manufacturer?: string;

  purchasePrice: number;
  sellingPrice: number;
  mrp: number;

  quantity: number;
  reorderLevel: number;
  unit: string;

  expiryDate: Date;
  description?: string;

  createdAt: Date;
  updatedAt: Date;
}

const medicineSchema = new Schema<IMedicine>(
  {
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
    },

    genericName: {
      type: String,
      trim: true,
    },

    brand: {
      type: String,
      trim: true,
    },

    category: {
      type: String,
      required: true,
      trim: true,
    },

    batchNumber: {
      type: String,
      required: true,
      trim: true,
    },

    barcode: {
      type: String,
      trim: true,
    },

    manufacturer: {
      type: String,
      trim: true,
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

    quantity: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    reorderLevel: {
      type: Number,
      default: 10,
      min: 0,
    },

    unit: {
      type: String,
      required: true,
      default: "Strip",
      trim: true,
    },

    expiryDate: {
      type: Date,
      required: true,
    },

    description: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  },
);

medicineSchema.index({ ownerId: 1, name: 1 });
medicineSchema.index({ ownerId: 1, batchNumber: 1 });

const Medicine = mongoose.models.Medicine || mongoose.model<IMedicine>("Medicine", medicineSchema);

export default Medicine;
