import mongoose, { Document, Schema, Types } from "mongoose";

export type PatientQueueVisitType = "WALK_IN" | "APPOINTMENT";
export type PatientQueuePriority = "NORMAL" | "URGENT" | "EMERGENCY";
export type PatientQueueStatus =
    | "WAITING"
    | "IN_CONSULTATION"
    | "COMPLETED"
    | "SKIPPED"
    | "CANCELLED";

export interface IPatientQueue extends Document {
    hospitalId: Types.ObjectId;
    patientId: Types.ObjectId;
    doctorId: Types.ObjectId;
    tokenNumber: number;
    queueDate: Date;
    visitType: PatientQueueVisitType;
    departmentName?: string;
    chiefComplaint?: string;
    priority: PatientQueuePriority;
    status: PatientQueueStatus;
    notes?: string;
    calledAt?: Date;
    consultationStartedAt?: Date;
    completedAt?: Date;
    createdBy: Types.ObjectId;
    updatedBy?: Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const patientQueueSchema = new Schema<IPatientQueue>(
    {
        hospitalId: {
            type: Schema.Types.ObjectId,
            ref: "Hospital",
            required: true,
            index: true,
        },
        patientId: {
            type: Schema.Types.ObjectId,
            ref: "HospitalPatient",
            required: true,
        },
        doctorId: {
            type: Schema.Types.ObjectId,
            ref: "HospitalDoctor",
            required: true,
        },
        tokenNumber: { type: Number, required: true, min: 1 },
        queueDate: { type: Date, required: true, index: true },
        visitType: {
            type: String,
            enum: ["WALK_IN", "APPOINTMENT"],
            default: "WALK_IN",
            required: true,
        },
        departmentName: { type: String, trim: true },
        chiefComplaint: { type: String, trim: true },
        priority: {
            type: String,
            enum: ["NORMAL", "URGENT", "EMERGENCY"],
            default: "NORMAL",
            required: true,
        },
        status: {
            type: String,
            enum: ["WAITING", "IN_CONSULTATION", "COMPLETED", "SKIPPED", "CANCELLED"],
            default: "WAITING",
            required: true,
        },
        notes: { type: String, trim: true },
        calledAt: Date,
        consultationStartedAt: Date,
        completedAt: Date,
        createdBy: { type: Schema.Types.ObjectId, required: true },
        updatedBy: { type: Schema.Types.ObjectId },
    },
    { timestamps: true, versionKey: false }
);

patientQueueSchema.index(
    { hospitalId: 1, queueDate: 1, tokenNumber: 1 },
    { unique: true }
);
patientQueueSchema.index({ hospitalId: 1, queueDate: 1, status: 1, priority: 1 });
patientQueueSchema.index({ hospitalId: 1, patientId: 1, queueDate: -1 });
patientQueueSchema.index({ hospitalId: 1, doctorId: 1, queueDate: 1 });

const PatientQueue =
    mongoose.models.PatientQueue ||
    mongoose.model<IPatientQueue>("PatientQueue", patientQueueSchema);

export default PatientQueue;
