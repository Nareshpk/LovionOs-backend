import mongoose, { Schema, type Model } from "mongoose";

// =====================================================
// TYPES
// =====================================================

export type IPDAdmissionType = "EMERGENCY" | "PLANNED" | "REFERRAL" | "OPD";

export type IPDAdmissionStatus = "ADMITTED" | "DISCHARGED" | "CANCELLED";

export type IPDDischargeType =
  | "NORMAL"
  | "AGAINST_MEDICAL_ADVICE"
  | "REFERRED"
  | "ABSCONDED"
  | "EXPIRED";

// =====================================================
// IPD ADMISSION SCHEMA
// =====================================================

const IPDAdmissionSchema = new Schema(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },

    admissionNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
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

    // Emergency record reference
    emergencyId: {
      type: Schema.Types.ObjectId,
      ref: "Emergency",
      default: null,
    },

    // Emergency IPD request reference
    emergencyRequestId: {
      type: Schema.Types.ObjectId,
      ref: "EmergencyIPDRequest",
      default: null,
    },

    admissionDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    admissionType: {
      type: String,
      enum: ["EMERGENCY", "PLANNED", "REFERRAL", "OPD"],
      required: true,
      default: "PLANNED",
    },

    admissionReason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },

    diagnosis: {
      type: [String],
      default: [],
    },

    notes: {
      type: String,
      trim: true,
      default: "",
      maxlength: 5000,
    },

    wardId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalWard",
      required: true,
      index: true,
    },

    roomId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalRoom",
      required: true,
      index: true,
    },

    bedId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalBed",
      required: true,
      index: true,
    },

    status: {
      type: String,
      enum: ["ADMITTED", "DISCHARGED", "CANCELLED"],
      default: "ADMITTED",
      required: true,
      index: true,
    },

    // Discharge details
    dischargeDate: {
      type: Date,
      default: null,
    },

    dischargeType: {
      type: String,
      enum: ["NORMAL", "AGAINST_MEDICAL_ADVICE", "REFERRED", "ABSCONDED", "EXPIRED"],
      default: null,
    },

    dischargeSummary: {
      type: String,
      trim: true,
      default: "",
    },

    dischargedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// =====================================================
// IPD ADMISSION INDEXES
// =====================================================

// Unique admission number per hospital
IPDAdmissionSchema.index(
  {
    hospitalId: 1,
    admissionNumber: 1,
  },
  {
    unique: true,
    name: "unique_hospital_admission_number",
  },
);

// Patient admission history
IPDAdmissionSchema.index(
  {
    hospitalId: 1,
    patientId: 1,
    status: 1,
    createdAt: -1,
  },
  {
    name: "patient_admission_history",
  },
);

// Bed admission lookup
IPDAdmissionSchema.index(
  {
    hospitalId: 1,
    bedId: 1,
    status: 1,
  },
  {
    name: "bed_admission_lookup",
  },
);

// Prevent duplicate Emergency admissions
// Only applies when emergencyId is an ObjectId
IPDAdmissionSchema.index(
  {
    hospitalId: 1,
    emergencyId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      emergencyId: {
        $type: "objectId",
      },
    },
    name: "unique_hospital_emergency_admission",
  },
);

// Prevent duplicate admissions for one Emergency IPD request
// Only applies when emergencyRequestId is an ObjectId
IPDAdmissionSchema.index(
  {
    hospitalId: 1,
    emergencyRequestId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      emergencyRequestId: {
        $type: "objectId",
      },
    },
    name: "unique_hospital_emergency_request_admission",
  },
);

// =====================================================
// IPD BED TRANSFER SCHEMA
// =====================================================

const IPDBedTransferSchema = new Schema(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },

    admissionId: {
      type: Schema.Types.ObjectId,
      ref: "IPDAdmission",
      required: true,
      index: true,
    },

    patientId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalPatient",
      required: true,
    },

    fromWardId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalWard",
      required: true,
    },

    fromRoomId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalRoom",
      required: true,
    },

    fromBedId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalBed",
      required: true,
    },

    toWardId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalWard",
      required: true,
    },

    toRoomId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalRoom",
      required: true,
    },

    toBedId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalBed",
      required: true,
    },

    transferDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    reason: {
      type: String,
      required: true,
      trim: true,
    },

    notes: {
      type: String,
      trim: true,
      default: "",
    },

    transferredBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// =====================================================
// IPD BED TRANSFER INDEXES
// =====================================================

IPDBedTransferSchema.index(
  {
    hospitalId: 1,
    admissionId: 1,
    transferDate: -1,
  },
  {
    name: "admission_bed_transfer_history",
  },
);

// =====================================================
// MODEL EXPORTS
// =====================================================

export const IPDAdmission: Model<any> =
  (mongoose.models.IPDAdmission as Model<any>) ||
  mongoose.model("IPDAdmission", IPDAdmissionSchema);

export const IPDBedTransfer: Model<any> =
  (mongoose.models.IPDBedTransfer as Model<any>) ||
  mongoose.model("IPDBedTransfer", IPDBedTransferSchema);
