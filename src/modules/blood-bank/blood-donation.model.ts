import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const BloodDonationSchema = new Schema(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    donationCode: { type: String, required: true, trim: true },
    donorId: { type: Schema.Types.ObjectId, ref: "BloodDonor", required: true, index: true },
    donationDate: { type: Date, required: true, default: Date.now },
    donationType: { type: String, enum: ["WHOLE_BLOOD", "APHERESIS"], default: "WHOLE_BLOOD" },
    volumeMl: { type: Number, required: true, min: 1 },
    collectedBy: { type: String, trim: true, default: "" },
    status: { type: String, enum: ["COLLECTED", "SCREENING", "APPROVED", "REJECTED"], default: "COLLECTED", index: true },
    notes: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);
BloodDonationSchema.index({ hospitalId: 1, donationCode: 1 }, { unique: true });

export type BloodDonationType = InferSchemaType<typeof BloodDonationSchema>;
const BloodDonation: Model<BloodDonationType> =
  (mongoose.models.BloodDonation as Model<BloodDonationType>) ||
  mongoose.model<BloodDonationType>("BloodDonation", BloodDonationSchema);
export default BloodDonation;
