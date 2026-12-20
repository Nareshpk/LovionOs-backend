import mongoose, { Document, Schema, Types } from "mongoose";

export type NurseGender = "MALE" | "FEMALE" | "OTHER";
export type NurseStatus = "ACTIVE" | "INACTIVE" | "ON_LEAVE";
export type NurseShift = "MORNING" | "EVENING" | "NIGHT" | "ROTATIONAL";
export type EmploymentType = "FULL_TIME" | "PART_TIME" | "CONTRACT" | "TEMPORARY";

export type NurseCertificateType =
  | "NURSING_CERTIFICATE"
  | "REGISTRATION_CERTIFICATE"
  | "EXPERIENCE_CERTIFICATE"
  | "EDUCATION_CERTIFICATE"
  | "OTHER";

export interface INurseCertificate {
  certificateName: string;
  certificateType: NurseCertificateType;
  fileName: string;
  filePath: string;
  mimeType: string;
  fileSize: number;
  uploadedAt: Date;
}

export interface IHospitalNurse extends Document {
  hospitalId: Types.ObjectId;
  departmentId?: Types.ObjectId | null;
  wardId?: Types.ObjectId | null;

  nurseId: string;
  registrationNumber: string;

  firstName: string;
  lastName: string;
  gender: NurseGender;
  dateOfBirth?: Date | null;

  qualification: string[];
  specialization?: string;
  experienceYears: number;

  phone: string;
  alternatePhone?: string;
  email?: string;

  address?: string;
  city?: string;
  state?: string;
  pincode?: string;

  joiningDate?: Date | null;
  shift: NurseShift;
  employmentType: EmploymentType;
  status: NurseStatus;

  profileImage?: string | null;
  certificates: INurseCertificate[];

  createdAt: Date;
  updatedAt: Date;
}

const CertificateSchema = new Schema<INurseCertificate>(
  {
    certificateName: { type: String, required: true, trim: true },
    certificateType: {
      type: String,
      enum: [
        "NURSING_CERTIFICATE",
        "REGISTRATION_CERTIFICATE",
        "EXPERIENCE_CERTIFICATE",
        "EDUCATION_CERTIFICATE",
        "OTHER",
      ],
      required: true,
    },
    fileName: { type: String, required: true },
    filePath: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const NurseSchema = new Schema<IHospitalNurse>(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },
    departmentId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalDepartment",
      default: null,
    },
    wardId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalWard",
      default: null,
    },

    nurseId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    registrationNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },

    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    gender: {
      type: String,
      enum: ["MALE", "FEMALE", "OTHER"],
      required: true,
    },
    dateOfBirth: { type: Date, default: null },

    qualification: {
      type: [String],
      required: true,
      default: [],
    },
    specialization: { type: String, trim: true, default: "" },
    experienceYears: { type: Number, min: 0, default: 0 },

    phone: { type: String, required: true, trim: true },
    alternatePhone: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },

    address: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    state: { type: String, trim: true, default: "" },
    pincode: { type: String, trim: true, default: "" },

    joiningDate: { type: Date, default: null },

    shift: {
      type: String,
      enum: ["MORNING", "EVENING", "NIGHT", "ROTATIONAL"],
      default: "ROTATIONAL",
    },
    employmentType: {
      type: String,
      enum: ["FULL_TIME", "PART_TIME", "CONTRACT", "TEMPORARY"],
      default: "FULL_TIME",
    },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE", "ON_LEAVE"],
      default: "ACTIVE",
      required: true,
    },

    profileImage: { type: String, default: null },
    certificates: {
      type: [CertificateSchema],
      default: [],
    },
  },
  { timestamps: true },
);

NurseSchema.index(
  { hospitalId: 1, nurseId: 1 },
  { unique: true, name: "unique_nurse_id_per_hospital" },
);

NurseSchema.index(
  { hospitalId: 1, registrationNumber: 1 },
  { unique: true, name: "unique_nurse_registration_per_hospital" },
);

NurseSchema.index({ hospitalId: 1, status: 1, createdAt: -1 });

export default mongoose.model<IHospitalNurse>("HospitalNurse", NurseSchema);
