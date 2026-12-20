import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const BloodIssueSchema = new Schema(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    issueNumber: { type: String, required: true, trim: true },
    requestId: { type: Schema.Types.ObjectId, ref: "BloodRequest", required: true, index: true },
    unitId: { type: Schema.Types.ObjectId, ref: "BloodUnit", required: true, index: true },
    patientId: { type: Schema.Types.ObjectId, ref: "HospitalPatient", default: null },
    patientName: { type: String, required: true, trim: true },
    bloodGroup: { type: String, required: true },
    component: { type: String, required: true },
    issuedBy: { type: String, required: true, trim: true },
    issuedAt: { type: Date, default: Date.now },
    receivedBy: { type: String, trim: true, default: "" },
    status: { type: String, enum: ["ISSUED", "RETURNED", "TRANSFUSED", "DISCARDED"], default: "ISSUED", index: true },
    returnReason: { type: String, trim: true, default: "" },
    notes: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);
BloodIssueSchema.index({ hospitalId: 1, issueNumber: 1 }, { unique: true });
BloodIssueSchema.index({ hospitalId: 1, requestId: 1, unitId: 1 }, { unique: true });

export type BloodIssueType = InferSchemaType<typeof BloodIssueSchema>;
const BloodIssue: Model<BloodIssueType> =
  (mongoose.models.BloodIssue as Model<BloodIssueType>) ||
  mongoose.model<BloodIssueType>("BloodIssue", BloodIssueSchema);
export default BloodIssue;
