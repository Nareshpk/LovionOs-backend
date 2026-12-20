import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

export const BLOOD_GROUPS = ["A_POSITIVE", "A_NEGATIVE", "B_POSITIVE", "B_NEGATIVE", "AB_POSITIVE", "AB_NEGATIVE", "O_POSITIVE", "O_NEGATIVE"] as const;
export const BLOOD_COMPONENTS = ["WHOLE_BLOOD", "PACKED_RBC", "PLATELETS", "FFP", "CRYOPRECIPITATE"] as const;

const BloodUnitSchema = new Schema(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    donationId: { type: Schema.Types.ObjectId, ref: "BloodDonation", required: true, index: true },
    donorId: { type: Schema.Types.ObjectId, ref: "BloodDonor", required: true },
    unitNumber: { type: String, required: true, trim: true },
    bloodGroup: { type: String, enum: BLOOD_GROUPS, required: true, index: true },
    component: { type: String, enum: BLOOD_COMPONENTS, required: true, index: true },
    volumeMl: { type: Number, required: true, min: 1 },
    collectionDate: { type: Date, required: true },
    expiryDate: { type: Date, required: true, index: true },
    screeningStatus: { type: String, enum: ["PENDING", "NON_REACTIVE", "REACTIVE", "INDETERMINATE"], default: "PENDING", index: true },
    status: { type: String, enum: ["QUARANTINED", "AVAILABLE", "RESERVED", "ISSUED", "EXPIRED", "DISCARDED"], default: "QUARANTINED", index: true },
    storageLocation: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);
BloodUnitSchema.index({ hospitalId:  1, unitNumber: 1 }, { unique: true });
BloodUnitSchema.index({ hospitalId: 1, status: 1, bloodGroup: 1, component: 1 });

export type BloodUnitType = InferSchemaType<typeof BloodUnitSchema>;
const BloodUnit: Model<BloodUnitType> =
  (mongoose.models.BloodUnit as Model<BloodUnitType>) ||
  mongoose.model<BloodUnitType>("BloodUnit", BloodUnitSchema);
export default BloodUnit;
