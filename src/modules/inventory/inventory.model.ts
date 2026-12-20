import mongoose, { Document, Schema } from "mongoose";

export interface IInventory extends Document {
  ownerId: mongoose.Types.ObjectId;
  medicineId: mongoose.Types.ObjectId;

  batchNumber: string;
  quantity: number;
  purchasePrice: number;
  sellingPrice: number;
  mrp: number;

  reorderLevel: number;
  expiryDate: Date;
  receivedDate: Date;

  supplierName?: string;
  notes?: string;
  sourcePurchaseId?: mongoose.Types.ObjectId;

  createdAt: Date;
  updatedAt: Date;
}

const inventorySchema = new Schema<IInventory>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    medicineId: {
      type: Schema.Types.ObjectId,
      ref: "Medicine",
      required: true,
      index: true,
    },

    batchNumber: {
      type: String,
      required: true,
      trim: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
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

    reorderLevel: {
      type: Number,
      default: 10,
      min: 0,
    },

    expiryDate: {
      type: Date,
      required: true,
    },

    receivedDate: {
      type: Date,
      default: Date.now,
    },

    supplierName: {
      type: String,
      trim: true,
    },

    notes: {
      type: String,
      trim: true,
    },
    sourcePurchaseId: {
      type: Schema.Types.ObjectId,
      ref: "Purchase",
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

inventorySchema.index({
  ownerId: 1,
  medicineId: 1,
  batchNumber: 1,
});

const Inventory =
  mongoose.models.Inventory || mongoose.model<IInventory>("Inventory", inventorySchema);

export default Inventory;
