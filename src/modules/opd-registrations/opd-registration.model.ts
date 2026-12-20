import mongoose, { Document, Schema, Types } from "mongoose";

export type OPDVisitType = "WALK_IN" | "APPOINTMENT";
export type OPDRegistrationStatus = "REGISTERED" | "CANCELLED";
export type OPDPriority = "NORMAL" | "URGENT";

export interface IOPDRegistration extends Document {
    hospitalId: Types.ObjectId;
    patientId: Types.ObjectId;
    doctorId: Types.ObjectId;
    registrationNumber: string;
    registrationDate: Date;
    visitType: OPDVisitType;
    departmentName?: string;
    chiefComplaint?: string;
    priority: OPDPriority;
    status: OPDRegistrationStatus;
    notes?: string;
    createdBy: Types.ObjectId;
    updatedBy?: Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const opdRegistrationSchema = new Schema<IOPDRegistration>(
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
        registrationNumber: {
            type: String,
            required: true,
            trim: true,
        },
        registrationDate: {
            type: Date,
            default: Date.now,
            required: true,
        },
        visitType: {
            type: String,
            enum: ["WALK_IN", "APPOINTMENT"],
            default: "WALK_IN",
            required: true,
        },
        departmentName: {
            type: String,
            trim: true,
        },
        chiefComplaint: {
            type: String,
            trim: true,
        },
        priority: {
            type: String,
            enum: ["NORMAL", "URGENT"],
            default: "NORMAL",
            required: true,
        },
        status: {
            type: String,
            enum: ["REGISTERED", "CANCELLED"],
            default: "REGISTERED",
            required: true,
        },
        notes: {
            type: String,
            trim: true,
        },
        createdBy: {
            type: Schema.Types.ObjectId,
            required: true,
        },
        updatedBy: {
            type: Schema.Types.ObjectId,
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

opdRegistrationSchema.index(
    { hospitalId: 1, registrationNumber: 1 },
    { unique: true }
);

opdRegistrationSchema.index({
    hospitalId: 1,
    patientId: 1,
    registrationDate: -1,
});

opdRegistrationSchema.index({
    hospitalId: 1,
    doctorId: 1,
    registrationDate: -1,
});

opdRegistrationSchema.index({
    hospitalId: 1,
    status: 1,
    registrationDate: -1,
});

const OPDRegistration =
    mongoose.models.OPDRegistration ||
    mongoose.model<IOPDRegistration>("OPDRegistration", opdRegistrationSchema);

export default OPDRegistration;
