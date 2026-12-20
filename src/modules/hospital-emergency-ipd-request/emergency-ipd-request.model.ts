import { Schema, model, models, type InferSchemaType } from "mongoose";

const schema = new Schema(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },
    emergencyId: {
      type: Schema.Types.ObjectId,
      ref: "Emergency",
      required: true,
      index: true,
    },
    patientId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalPatient",
      required: true,
      index: true,
    },
    doctorId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalDoctor",
      default: null,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    status: {
      type: String,
      enum: ["PENDING", "ACCEPTED", "REJECTED", "COMPLETED"],
      default: "PENDING",
      required: true,
      index: true,
    },
    ipdAdmissionId: {
      type: Schema.Types.ObjectId,
      ref: "IPDAdmission",
      default: null,
    },
    requestedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    requestedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  },
);

// Only one active request per Emergency record.
// A rejected request can be submitted again.
schema.index(
  { hospitalId: 1, emergencyId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ["PENDING", "ACCEPTED"] },
    },
  },
);

schema.index({ hospitalId: 1, status: 1, requestedAt: -1 });

export type EmergencyIPDRequestType = InferSchemaType<typeof schema>;

const EmergencyIPDRequest = models.EmergencyIPDRequest || model("EmergencyIPDRequest", schema);

export default EmergencyIPDRequest;
