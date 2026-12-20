import mongoose, { Schema, Document, Model, Types } from "mongoose";

// =====================================================
// TYPES
// =====================================================

export type TriageLevel = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

export type EmergencyStatus =
  | "WAITING"
  | "UNDER_TREATMENT"
  | "ADMITTED"
  | "DISCHARGED"
  | "REFERRED";

export interface IEmergencyVital {
  bloodPressure?: string;
  pulse?: number;
  temperature?: number;
  respiratoryRate?: number;
  spo2?: number;
  weight?: number;
  recordedAt: Date;
  recordedBy?: Types.ObjectId;
}

export interface IEmergencyTreatment {
  treatment: string;
  notes?: string;
  treatedBy?: Types.ObjectId;
  treatedAt: Date;
}

// =====================================================
// EMERGENCY INTERFACE
// =====================================================

export interface IEmergency extends Document {
  hospitalId: Types.ObjectId;

  emergencyNumber: string;

  patientId: Types.ObjectId;

  doctorId?: Types.ObjectId;

  triageLevel: TriageLevel;

  chiefComplaint: string;

  arrivalMode?: string;

  arrivalDate: Date;

  status: EmergencyStatus;

  wardId?: Types.ObjectId;

  bedId?: Types.ObjectId;

  // IPD Admission Reference
  ipdAdmissionId?: Types.ObjectId | null;

  vitals: IEmergencyVital[];

  treatments: IEmergencyTreatment[];

  notes?: string;

  dischargeDate?: Date;

  dischargeSummary?: string;

  createdBy?: Types.ObjectId;

  createdAt: Date;

  updatedAt: Date;
}

// =====================================================
// VITALS SCHEMA
// =====================================================

const EmergencyVitalSchema = new Schema<IEmergencyVital>(
  {
    bloodPressure: {
      type: String,
      trim: true,
    },

    pulse: {
      type: Number,
      min: 0,
    },

    temperature: {
      type: Number,
      min: 0,
    },

    respiratoryRate: {
      type: Number,
      min: 0,
    },

    spo2: {
      type: Number,
      min: 0,
      max: 100,
    },

    weight: {
      type: Number,
      min: 0,
    },

    recordedAt: {
      type: Date,
      default: Date.now,
    },

    recordedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
  },
  {
    _id: true,
  },
);

// =====================================================
// TREATMENT SCHEMA
// =====================================================

const EmergencyTreatmentSchema = new Schema<IEmergencyTreatment>(
  {
    treatment: {
      type: String,
      required: true,
      trim: true,
    },

    notes: {
      type: String,
      trim: true,
    },

    treatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },

    treatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    _id: true,
  },
);

// =====================================================
// MAIN EMERGENCY SCHEMA
// =====================================================

const EmergencySchema = new Schema<IEmergency>(
  {
    // Hospital
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },

    // Emergency Number
    emergencyNumber: {
      type: String,
      required: true,
      trim: true,
    },

    // Patient Reference
    patientId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalPatient",
      required: true,
      index: true,
    },

    // Doctor Reference
    doctorId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalDoctor",
      required: false,
      default: undefined,
      index: true,
    },

    // Triage Priority
    triageLevel: {
      type: String,
      enum: ["CRITICAL", "HIGH", "MEDIUM", "LOW"],
      default: "MEDIUM",
      required: true,
    },

    // Chief Complaint
    chiefComplaint: {
      type: String,
      required: true,
      trim: true,
    },

    // Arrival Mode
    arrivalMode: {
      type: String,
      trim: true,
      enum: ["WALK_IN", "AMBULANCE", "REFERRED", "OTHER"],
    },

    // Arrival Date
    arrivalDate: {
      type: Date,
      default: Date.now,
      required: true,
    },

    // Emergency Status
    status: {
      type: String,
      enum: ["WAITING", "UNDER_TREATMENT", "ADMITTED", "DISCHARGED", "REFERRED"],
      default: "WAITING",
      required: true,
      index: true,
    },

    // Ward Reference
    wardId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalWard",
      default: undefined,
    },

    // Bed Reference
    bedId: {
      type: Schema.Types.ObjectId,
      ref: "HospitalBed",
      default: undefined,
    },

    // IPD Admission Reference
    ipdAdmissionId: {
      type: Schema.Types.ObjectId,
      ref: "IPDAdmission",
      default: null,
      index: true,
    },

    // Patient Vitals History
    vitals: {
      type: [EmergencyVitalSchema],
      default: [],
    },

    // Treatment History
    treatments: {
      type: [EmergencyTreatmentSchema],
      default: [],
    },

    // Additional Notes
    notes: {
      type: String,
      trim: true,
    },

    // Discharge Information
    dischargeDate: {
      type: Date,
    },

    dischargeSummary: {
      type: String,
      trim: true,
    },

    // Created By
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// =====================================================
// INDEXES
// =====================================================

// Unique Emergency Number Per Hospital
EmergencySchema.index(
  {
    hospitalId: 1,
    emergencyNumber: 1,
  },
  {
    unique: true,
  },
);

// Dashboard Status Filtering
EmergencySchema.index({
  hospitalId: 1,
  status: 1,
  createdAt: -1,
});

// Patient Emergency History
EmergencySchema.index({
  hospitalId: 1,
  patientId: 1,
  createdAt: -1,
});

// Doctor-wise Emergency Records
EmergencySchema.index({
  hospitalId: 1,
  doctorId: 1,
  status: 1,
});

// Triage Filtering
EmergencySchema.index({
  hospitalId: 1,
  triageLevel: 1,
  status: 1,
});

// IPD Admission Lookup
EmergencySchema.index({
  hospitalId: 1,
  ipdAdmissionId: 1,
});

// =====================================================
// MODEL
// =====================================================

const Emergency: Model<IEmergency> =
  mongoose.models.Emergency || mongoose.model<IEmergency>("Emergency", EmergencySchema);

export default Emergency;
