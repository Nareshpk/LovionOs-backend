import { Schema, model, Types } from "mongoose";

export type ExpiryAlertLevel = "expired" | "critical" | "warning" | "upcoming";
export type ExpiryAlertStatus = "active" | "dismissed" | "resolved";

export interface IExpiryAlert {
  ownerId: Types.ObjectId;
  inventoryId: Types.ObjectId;
  medicineName: string;
  batchNumber: string;
  expiryDate: Date;
  availableQuantity: number;
  daysRemaining: number;
  alertLevel: ExpiryAlertLevel;
  status: ExpiryAlertStatus;
  notes?: string;
  reminderDate?: Date;
  dismissedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const expiryAlertSchema = new Schema<IExpiryAlert>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    inventoryId: {
      type: Schema.Types.ObjectId,
      ref: "Inventory",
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
    availableQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    daysRemaining: {
      type: Number,
      required: true,
    },
    alertLevel: {
      type: String,
      enum: ["expired", "critical", "warning", "upcoming"],
      required: true,
    },
    status: {
      type: String,
      enum: ["active", "dismissed", "resolved"],
      default: "active",
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    reminderDate: Date,
    dismissedAt: Date,
  },
  {
    timestamps: true,
  },
);

expiryAlertSchema.index({ ownerId: 1, expiryDate: 1 });
expiryAlertSchema.index({ ownerId: 1, status: 1 });
expiryAlertSchema.index({ ownerId: 1, inventoryId: 1 }, { unique: true });

const ExpiryAlert = model<IExpiryAlert>("ExpiryAlert", expiryAlertSchema);

export default ExpiryAlert;
