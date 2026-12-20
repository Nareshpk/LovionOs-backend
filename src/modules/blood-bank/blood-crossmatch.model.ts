import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const BloodCrossmatchSchema = new Schema(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    requestId: { type: Schema.Types.ObjectId, ref: "BloodRequest", required: true, index: true },
    unitId: { type: Schema.Types.ObjectId, ref: "BloodUnit", required: true, index: true },
    result: { type: String, enum: ["COMPATIBLE", "INCOMPATIBLE", "INDETERMINATE"], required: true },
    method: { type: String, trim: true, default: "" },
    performedBy: { type: String, required: true, trim: true },
    performedAt: { type: Date, default: Date.now },
    remarks: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);
BloodCrossmatchSchema.index({ hospitalId: 1, requestId: 1, unitId: 1 }, { unique: true });

export type BloodCrossmatchType = InferSchemaType<typeof BloodCrossmatchSchema>;
const BloodCrossmatch: Model<BloodCrossmatchType> =
  (mongoose.models.BloodCrossmatch as Model<BloodCrossmatchType>) ||
  mongoose.model<BloodCrossmatchType>("BloodCrossmatch", BloodCrossmatchSchema);
export default BloodCrossmatch;
