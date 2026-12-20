import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const ScreeningResultSchema = new Schema(
  {
    testName: { type: String, enum: ["HIV_1_2", "HBSAG", "HCV", "MALARIA", "SYPHILIS"], required: true },
    result: { type: String, enum: ["NON_REACTIVE", "REACTIVE", "INDETERMINATE", "NOT_DONE"], required: true },
    method: { type: String, trim: true, default: "" },
    remarks: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const BloodScreeningSchema = new Schema(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    donationId: { type: Schema.Types.ObjectId, ref: "BloodDonation", required: true, index: true },
    unitId: { type: Schema.Types.ObjectId, ref: "BloodUnit", default: null },
    results: { type: [ScreeningResultSchema], default: [] },
    overallStatus: { type: String, enum: ["PENDING", "NON_REACTIVE", "REACTIVE", "INDETERMINATE"], default: "PENDING", index: true },
    testedBy: { type: String, trim: true, default: "" },
    testedAt: { type: Date, default: null },
    remarks: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);

export type BloodScreeningType = InferSchemaType<typeof BloodScreeningSchema>;
const BloodScreening: Model<BloodScreeningType> =
  (mongoose.models.BloodScreening as Model<BloodScreeningType>) ||
  mongoose.model<BloodScreeningType>("BloodScreening", BloodScreeningSchema);
export default BloodScreening;
