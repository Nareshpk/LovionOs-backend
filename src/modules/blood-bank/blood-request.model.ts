import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const BloodRequestSchema = new Schema(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
    requestNumber: { type: String, required: true, trim: true },
    patientId: { type: Schema.Types.ObjectId, ref: "HospitalPatient", default: null, index: true },
    patientName: { type: String, required: true, trim: true },
    patientUhid: { type: String, trim: true, default: "" },
    patientAge: { type: Number, min: 0, default: null },
    patientGender: { type: String, enum: ["MALE", "FEMALE", "OTHER", ""], default: "" },
    wardOrDepartment: { type: String, trim: true, default: "" },
    doctorId: { type: Schema.Types.ObjectId, ref: "HospitalDoctor", default: null },
    doctorName: { type: String, trim: true, default: "" },
    bloodGroup: { type: String, enum: ["A_POSITIVE", "A_NEGATIVE", "B_POSITIVE", "B_NEGATIVE", "AB_POSITIVE", "AB_NEGATIVE", "O_POSITIVE", "O_NEGATIVE"], required: true },
    component: { type: String, enum: ["WHOLE_BLOOD", "PACKED_RBC", "PLATELETS", "FFP", "CRYOPRECIPITATE"], required: true },
    unitsRequired: { type: Number, required: true, min: 1 },
    priority: { type: String, enum: ["ROUTINE", "URGENT", "EMERGENCY"], default: "ROUTINE", index: true },
    indication: { type: String, required: true, trim: true },
    requiredBy: { type: Date, default: null },
    status: { type: String, enum: ["PENDING", "APPROVED", "CROSSMATCH_PENDING", "READY", "PARTIALLY_ISSUED", "ISSUED", "REJECTED", "CANCELLED"], default: "PENDING", index: true },
    requestedBy: { type: String, trim: true, default: "" },
    approvedBy: { type: String, trim: true, default: "" },
    remarks: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);
BloodRequestSchema.index({ hospitalId: 1, requestNumber: 1 }, { unique: true });

export type BloodRequestType = InferSchemaType<typeof BloodRequestSchema>;
const BloodRequest: Model<BloodRequestType> =
  (mongoose.models.BloodRequest as Model<BloodRequestType>) ||
  mongoose.model<BloodRequestType>("BloodRequest", BloodRequestSchema);
export default BloodRequest;
