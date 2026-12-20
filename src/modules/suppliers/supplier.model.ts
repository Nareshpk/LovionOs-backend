import mongoose, { Document, Schema } from "mongoose";

export interface ISupplier extends Document {
  ownerId: mongoose.Types.ObjectId;

  supplierName: string;
  contactPerson?: string;
  phone: string;
  alternatePhone?: string;
  email?: string;

  gstNumber?: string;
  drugLicenseNumber?: string;

  address?: string;
  city?: string;
  state?: string;
  pincode?: string;

  openingBalance: number;
  notes?: string;

  status: "active" | "inactive";

  createdAt: Date;
  updatedAt: Date;
}

const supplierSchema = new Schema<ISupplier>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    supplierName: {
      type: String,
      required: [true, "Supplier name is required"],
      trim: true,
    },

    contactPerson: {
      type: String,
      trim: true,
    },

    phone: {
      type: String,
      required: [true, "Phone number is required"],
      trim: true,
    },

    alternatePhone: {
      type: String,
      trim: true,
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
    },

    gstNumber: {
      type: String,
      trim: true,
      uppercase: true,
    },

    drugLicenseNumber: {
      type: String,
      trim: true,
      uppercase: true,
    },

    address: {
      type: String,
      trim: true,
    },

    city: {
      type: String,
      trim: true,
    },

    state: {
      type: String,
      trim: true,
    },

    pincode: {
      type: String,
      trim: true,
    },

    openingBalance: {
      type: Number,
      default: 0,
      min: 0,
    },

    notes: {
      type: String,
      trim: true,
    },

    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
    },
  },
  {
    timestamps: true,
  },
);

// Supplier phone unique per owner
supplierSchema.index({ ownerId: 1, phone: 1 }, { unique: true });

const Supplier = mongoose.model<ISupplier>("Supplier", supplierSchema);

export default Supplier;
