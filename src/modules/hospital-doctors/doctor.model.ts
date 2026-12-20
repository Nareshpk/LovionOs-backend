import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

// =====================================================
// DOCTOR GENDER
// =====================================================

export const DOCTOR_GENDERS = ["MALE", "FEMALE", "OTHER"] as const;

export type DoctorGender = (typeof DOCTOR_GENDERS)[number];

// =====================================================
// DOCTOR STATUS
// =====================================================

export const DOCTOR_STATUSES = ["ACTIVE", "INACTIVE", "ON_LEAVE"] as const;

export type DoctorStatus = (typeof DOCTOR_STATUSES)[number];

// =====================================================
// CERTIFICATE TYPES
// =====================================================

export const DOCTOR_CERTIFICATE_TYPES = [
  "MEDICAL_DEGREE",
  "SPECIALIZATION",
  "MEDICAL_REGISTRATION",
  "EXPERIENCE",
  "OTHER",
] as const;

export type DoctorCertificateType = (typeof DOCTOR_CERTIFICATE_TYPES)[number];

// =====================================================
// ALLOWED CERTIFICATE MIME TYPES
// =====================================================

export const DOCTOR_CERTIFICATE_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type DoctorCertificateMimeType = (typeof DOCTOR_CERTIFICATE_MIME_TYPES)[number];

// =====================================================
// CERTIFICATE INTERFACE
// =====================================================

export interface IDoctorCertificate {
  _id?: Types.ObjectId;

  certificateName: string;

  certificateType: DoctorCertificateType;

  fileName: string;

  filePath: string;

  mimeType: DoctorCertificateMimeType;

  fileSize: number;

  uploadedAt: Date;
}

// =====================================================
// DOCTOR INTERFACE
// =====================================================

export interface IHospitalDoctor extends Document {
  hospitalId: Types.ObjectId;

  departmentId: Types.ObjectId;

  doctorCode: string;

  registrationNumber: string;

  firstName: string;

  lastName: string;

  gender: DoctorGender;

  dateOfBirth?: Date | null;

  email: string;

  phone: string;

  alternatePhone?: string;

  qualification: string[];

  specialization: string;

  experienceYears: number;

  consultationFee: number;

  licenseNumber: string;

  joiningDate?: Date | null;

  address?: string;

  city?: string;

  state?: string;

  pincode?: string;

  profileImage?: string | null;

  certificates: Types.DocumentArray<IDoctorCertificate>;

  status: DoctorStatus;

  createdAt: Date;

  updatedAt: Date;
}

// =====================================================
// CERTIFICATE SCHEMA
// =====================================================

const doctorCertificateSchema = new Schema<IDoctorCertificate>(
  {
    certificateName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    certificateType: {
      type: String,
      enum: DOCTOR_CERTIFICATE_TYPES,
      required: true,
    },

    fileName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },

    filePath: {
      type: String,
      required: true,
      trim: true,
    },

    mimeType: {
      type: String,
      enum: DOCTOR_CERTIFICATE_MIME_TYPES,
      required: true,
    },

    fileSize: {
      type: Number,
      required: true,
      min: 1,
    },

    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    _id: true,
    id: false,
  },
);

// =====================================================
// HOSPITAL DOCTOR SCHEMA
// =====================================================

const hospitalDoctorSchema = new Schema<IHospitalDoctor>(
  {
    // -----------------------------------------------
    // HOSPITAL
    // -----------------------------------------------

    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },

    // -----------------------------------------------
    // DEPARTMENT
    // -----------------------------------------------

    departmentId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalDepartment",
      required: true,
      index: true,
    },

    // -----------------------------------------------
    // DOCTOR IDENTIFICATION
    // -----------------------------------------------

    doctorCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 50,
    },

    registrationNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 100,
    },

    // -----------------------------------------------
    // PERSONAL INFORMATION
    // -----------------------------------------------

    firstName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    lastName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    gender: {
      type: String,
      enum: DOCTOR_GENDERS,
      required: true,
    },

    dateOfBirth: {
      type: Date,
      default: null,
    },

    // -----------------------------------------------
    // CONTACT INFORMATION
    // -----------------------------------------------

    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },

    phone: {
      type: String,
      required: true,
      trim: true,
    },

    alternatePhone: {
      type: String,
      trim: true,
      default: "",
    },

    // -----------------------------------------------
    // PROFESSIONAL INFORMATION
    // -----------------------------------------------

    qualification: {
      type: [String],
      required: true,
      default: [],

      validate: {
        validator: (values: string[]) =>
          Array.isArray(values) &&
          values.length > 0 &&
          values.every((value) => typeof value === "string" && value.trim().length > 0),

        message: "At least one valid qualification is required.",
      },
    },

    specialization: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    experienceYears: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    consultationFee: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    licenseNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    joiningDate: {
      type: Date,
      default: null,
    },

    // -----------------------------------------------
    // ADDRESS INFORMATION
    // -----------------------------------------------

    address: {
      type: String,
      trim: true,
      default: "",
    },

    city: {
      type: String,
      trim: true,
      default: "",
    },

    state: {
      type: String,
      trim: true,
      default: "",
    },

    pincode: {
      type: String,
      trim: true,
      default: "",
    },

    // -----------------------------------------------
    // PROFILE IMAGE
    // -----------------------------------------------

    profileImage: {
      type: String,
      default: null,
      trim: true,
    },

    // -----------------------------------------------
    // CERTIFICATES
    // -----------------------------------------------

    certificates: {
      type: [doctorCertificateSchema],
      default: [],
    },

    // -----------------------------------------------
    // DOCTOR STATUS
    // -----------------------------------------------

    status: {
      type: String,
      enum: DOCTOR_STATUSES,
      default: "ACTIVE",
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    minimize: false,
  },
);

// =====================================================
// DATABASE INDEXES
// =====================================================

// Unique doctor code per hospital
hospitalDoctorSchema.index(
  {
    hospitalId: 1,
    doctorCode: 1,
  },
  {
    unique: true,
    name: "unique_doctor_code_per_hospital",
  },
);

// Unique registration number per hospital
hospitalDoctorSchema.index(
  {
    hospitalId: 1,
    registrationNumber: 1,
  },
  {
    unique: true,
    name: "unique_registration_per_hospital",
  },
);

// Unique email per hospital
hospitalDoctorSchema.index(
  {
    hospitalId: 1,
    email: 1,
  },
  {
    unique: true,
    name: "unique_doctor_email_per_hospital",
  },
);

// Department and status filtering
hospitalDoctorSchema.index(
  {
    hospitalId: 1,
    departmentId: 1,
    status: 1,
  },
  {
    name: "doctor_department_status_index",
  },
);

// Doctor name search
hospitalDoctorSchema.index(
  {
    hospitalId: 1,
    firstName: 1,
    lastName: 1,
  },
  {
    name: "doctor_name_search_index",
  },
);

// =====================================================
// MODEL EXPORT
// =====================================================

const HospitalDoctor: Model<IHospitalDoctor> =
  (mongoose.models.HospitalDoctor as Model<IHospitalDoctor> | undefined) ||
  mongoose.model<IHospitalDoctor>("HospitalDoctor", hospitalDoctorSchema);

export default HospitalDoctor;
