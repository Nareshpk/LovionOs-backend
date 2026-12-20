import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const BloodDonorSchema = new Schema(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    donorCode: { type: String, required: true, trim: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, trim: true, default: "" },
    dateOfBirth: { type: Date, required: true },
    gender: { type: String, enum: ["MALE", "FEMALE", "OTHER"], required: true },
    bloodGroup: { type: String, enum: ["A_POSITIVE", "A_NEGATIVE", "B_POSITIVE", "B_NEGATIVE", "AB_POSITIVE", "AB_NEGATIVE", "O_POSITIVE", "O_NEGATIVE"], required: true, index: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: "" },
    address: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    lastDonationDate: { type: Date, default: null },
    status: { type: String, enum: ["ACTIVE", "INACTIVE", "DEFERRED"], default: "ACTIVE", index: true },
    deferralReason: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);
BloodDonorSchema.index({ hospitalId: 1, donorCode: 1 }, { unique: true });
BloodDonorSchema.index({ hospitalId: 1, phone: 1 });

export type BloodDonorType = InferSchemaType<typeof BloodDonorSchema>;
const BloodDonor: Model<BloodDonorType> =
  (mongoose.models.BloodDonor as Model<BloodDonorType>) ||
  mongoose.model<BloodDonorType>("BloodDonor", BloodDonorSchema);
export default BloodDonor;
