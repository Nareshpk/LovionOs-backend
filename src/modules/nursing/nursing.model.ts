import { Schema, model, models, Types, Document } from "mongoose";

import {
  MedicationAdministrationStatus,
  NursingTaskPriority,
  NursingTaskStatus,
} from "./nursing.types";

// =====================================================
// COMMON NURSING BASE
// =====================================================

interface NursingBase {
  hospitalId: Types.ObjectId;
  patientId: Types.ObjectId;
  admissionId: Types.ObjectId;
  createdBy: Types.ObjectId;
}

const nursingBase = {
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
    index: true,
  },

  admissionId: {
    type: Schema.Types.ObjectId,
    ref: "IPDAdmission",
    required: true,
    index: true,
  },

  createdBy: {
    type: Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
};

// =====================================================
// VITAL SIGNS
// =====================================================

const vitalSchema = new Schema(
  {
    ...nursingBase,

    recordedAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },

    temperatureC: {
      type: Number,
      min: 25,
      max: 45,
    },

    pulseBpm: {
      type: Number,
      min: 0,
      max: 300,
    },

    respiratoryRate: {
      type: Number,
      min: 0,
      max: 100,
    },

    systolicBP: {
      type: Number,
      min: 0,
      max: 350,
    },

    diastolicBP: {
      type: Number,
      min: 0,
      max: 250,
    },

    spo2: {
      type: Number,
      min: 0,
      max: 100,
    },

    bloodGlucose: {
      type: Number,
      min: 0,
      max: 2000,
    },

    weightKg: {
      type: Number,
      min: 0,
      max: 500,
    },

    heightCm: {
      type: Number,
      min: 0,
      max: 300,
    },

    painScore: {
      type: Number,
      min: 0,
      max: 10,
    },

    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

vitalSchema.index({
  hospitalId: 1,
  admissionId: 1,
  recordedAt: -1,
});

// =====================================================
// NURSING NOTES
// =====================================================

const nursingNoteSchema = new Schema(
  {
    ...nursingBase,

    note: {
      type: String,
      required: true,
      trim: true,
      maxlength: 10000,
    },

    category: {
      type: String,
      enum: ["GENERAL", "ASSESSMENT", "CARE_PLAN", "HANDOVER", "INCIDENT"],
      default: "GENERAL",
    },

    notedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

nursingNoteSchema.index({
  hospitalId: 1,
  admissionId: 1,
  notedAt: -1,
});

// =====================================================
// MEDICATION ADMINISTRATION
// =====================================================

const medicationAdministrationSchema = new Schema(
  {
    ...nursingBase,

    prescriptionId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },

    medicineId: {
      type: Schema.Types.ObjectId,
      required: true,
    },

    medicineName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    dose: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    route: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    scheduledAt: {
      type: Date,
      required: true,
      index: true,
    },

    administeredAt: {
      type: Date,
    },

    status: {
      type: String,
      enum: ["GIVEN", "NOT_GIVEN", "REFUSED", "HELD"],
      required: true,
    },

    reason: {
      type: String,
      trim: true,
      maxlength: 1000,
    },

    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
    },

    administeredBy: {
      type: Schema.Types.ObjectId,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// Different medicines in the same prescription can have
// the same scheduledAt.
//
// Duplicate is prevented only when all four values match:
// hospitalId + prescriptionId + medicineId + scheduledAt.

medicationAdministrationSchema.index(
  {
    hospitalId: 1,
    prescriptionId: 1,
    medicineId: 1,
    scheduledAt: 1,
  },
  {
    unique: true,
    name: "unique_prescription_medicine_schedule",
  },
);

medicationAdministrationSchema.index({
  hospitalId: 1,
  admissionId: 1,
  scheduledAt: -1,
});

// =====================================================
// INTAKE & OUTPUT
// =====================================================

const intakeOutputSchema = new Schema(
  {
    ...nursingBase,

    entryType: {
      type: String,
      enum: ["INTAKE", "OUTPUT"],
      required: true,
    },

    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    amountMl: {
      type: Number,
      required: true,
      min: 0,
      max: 100000,
    },

    recordedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },

    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

intakeOutputSchema.index({
  hospitalId: 1,
  admissionId: 1,
  recordedAt: -1,
});

// =====================================================
// NURSING TASKS
// =====================================================

const taskSchema = new Schema(
  {
    ...nursingBase,

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 3000,
    },

    priority: {
      type: String,
      enum: ["LOW", "NORMAL", "HIGH", "URGENT"],
      default: "NORMAL",
    },

    status: {
      type: String,
      enum: ["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"],
      default: "PENDING",
      index: true,
    },

    dueAt: {
      type: Date,
    },

    assignedTo: {
      type: Schema.Types.ObjectId,
    },

    completedBy: {
      type: Schema.Types.ObjectId,
    },

    completedAt: {
      type: Date,
    },

    completionNotes: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

taskSchema.index({
  hospitalId: 1,
  admissionId: 1,
  status: 1,
  dueAt: 1,
});

// =====================================================
// PATIENT OBSERVATIONS
// =====================================================

const observationSchema = new Schema(
  {
    ...nursingBase,

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    details: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },

    severity: {
      type: String,
      enum: ["NORMAL", "WARNING", "CRITICAL"],
      default: "NORMAL",
      index: true,
    },

    observedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

observationSchema.index({
  hospitalId: 1,
  admissionId: 1,
  observedAt: -1,
});

// =====================================================
// DOCUMENT INTERFACES
// =====================================================

export interface NursingVitalDocument extends Document, NursingBase {}

export interface NursingNoteDocument extends Document, NursingBase {}

export interface MedicationAdministrationDocument extends Document, NursingBase {
  status: MedicationAdministrationStatus;
}

export interface NursingTaskDocument extends Document, NursingBase {
  status: NursingTaskStatus;
  priority: NursingTaskPriority;
}

export interface NursingObservationDocument extends Document, NursingBase {
  title: string;
  details: string;
  severity: "NORMAL" | "WARNING" | "CRITICAL";
  observedAt: Date;
}

// =====================================================
// MODELS
// =====================================================

export const NursingVital =
  models.NursingVital || model<NursingVitalDocument>("NursingVital", vitalSchema);

export const NursingNote =
  models.NursingNote || model<NursingNoteDocument>("NursingNote", nursingNoteSchema);

export const MedicationAdministration =
  models.MedicationAdministration ||
  model<MedicationAdministrationDocument>(
    "MedicationAdministration",
    medicationAdministrationSchema,
  );

export const NursingIntakeOutput =
  models.NursingIntakeOutput || model("NursingIntakeOutput", intakeOutputSchema);

export const NursingTask =
  models.NursingTask || model<NursingTaskDocument>("NursingTask", taskSchema);

export const NursingObservation =
  models.NursingObservation ||
  model<NursingObservationDocument>("NursingObservation", observationSchema);
