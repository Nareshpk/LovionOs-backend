import mongoose, { Document, Schema, Types } from "mongoose";

export type PatientGender = "MALE" | "FEMALE" | "OTHER";
export type PatientStatus = "ACTIVE" | "INACTIVE" | "DECEASED";
export type BloodGroup = "A_POSITIVE" | "A_NEGATIVE" | "B_POSITIVE" | "B_NEGATIVE" | "AB_POSITIVE" | "AB_NEGATIVE" | "O_POSITIVE" | "O_NEGATIVE" | "UNKNOWN";

export interface IHospitalPatient extends Document {
  hospitalId: Types.ObjectId;
  uhid: string;
  firstName: string;
  lastName: string;
  gender: PatientGender;
  dateOfBirth?: Date | null;
  bloodGroup: BloodGroup;
  phone: string;
  alternatePhone?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  country: string;
  pincode?: string;
  emergencyContact?: { name?: string; relationship?: string; phone?: string };
  allergies: string[];
  medicalConditions: string[];
  currentMedications: string[];
  insurance?: { provider?: string; policyNumber?: string; validUntil?: Date | null };
  status: PatientStatus;
  createdAt: Date;
  updatedAt: Date;
}

const HospitalPatientSchema = new Schema<IHospitalPatient>({
  hospitalId: { type: Schema.Types.ObjectId, ref: "Hospital", required: true, index: true },
  uhid: { type: String, required: true, trim: true, uppercase: true },
  firstName: { type: String, required: true, trim: true },
  lastName: { type: String, required: true, trim: true },
  gender: { type: String, enum: ["MALE", "FEMALE", "OTHER"], required: true },
  dateOfBirth: { type: Date, default: null },
  bloodGroup: {
    type: String,
    enum: ["A_POSITIVE", "A_NEGATIVE", "B_POSITIVE", "B_NEGATIVE", "AB_POSITIVE", "AB_NEGATIVE", "O_POSITIVE", "O_NEGATIVE", "UNKNOWN"],
    default: "UNKNOWN",
  },
  phone: { type: String, required: true, trim: true },
  alternatePhone: { type: String, trim: true, default: "" },
  email: { type: String, trim: true, lowercase: true, default: "" },
  address: { type: String, trim: true, default: "" },
  city: { type: String, trim: true, default: "" },
  state: { type: String, trim: true, default: "" },
  country: { type: String, trim: true, default: "India" },
  pincode: { type: String, trim: true, default: "" },
  emergencyContact: {
    name: { type: String, trim: true, default: "" },
    relationship: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
  },
  allergies: { type: [String], default: [] },
  medicalConditions: { type: [String], default: [] },
  currentMedications: { type: [String], default: [] },
  insurance: {
    provider: { type: String, trim: true, default: "" },
    policyNumber: { type: String, trim: true, default: "" },
    validUntil: { type: Date, default: null },
  },
  status: { type: String, enum: ["ACTIVE", "INACTIVE", "DECEASED"], default: "ACTIVE", required: true },
}, { timestamps: true });

HospitalPatientSchema.index({ hospitalId: 1, uhid: 1 }, { unique: true, name: "unique_uhid_per_hospital" });
HospitalPatientSchema.index({ hospitalId: 1, status: 1, createdAt: -1 });
HospitalPatientSchema.index({ hospitalId: 1, phone: 1 });

export default mongoose.model<IHospitalPatient>("HospitalPatient", HospitalPatientSchema);
