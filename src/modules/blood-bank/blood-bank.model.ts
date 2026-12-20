import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const BloodBankSchema = new Schema(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, unique: true, index: true },
    bankName: { type: String, trim: true, default: "Hospital Blood Bank" },
    licenseNumber: { type: String, trim: true, default: "" },
    contactNumber: { type: String, trim: true, default: "" },
    address: { type: String, trim: true, default: "" },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE", index: true },
  },
  { timestamps: true }
);

export type BloodBankType = InferSchemaType<typeof BloodBankSchema>;
const BloodBank: Model<BloodBankType> =
  (mongoose.models.BloodBank as Model<BloodBankType>) ||
  mongoose.model<BloodBankType>("BloodBank", BloodBankSchema);

export default BloodBank;
