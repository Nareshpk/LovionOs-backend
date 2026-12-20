import { Types } from "mongoose";

// =====================================================
// ENUM TYPES
// =====================================================

export type NursingTaskStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export type NursingTaskPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

export type MedicationAdministrationStatus = "GIVEN" | "NOT_GIVEN" | "REFUSED" | "HELD";

// =====================================================
// NURSING ACTOR
// =====================================================

export interface NursingActor {
  ownerId: string;
  userId: string;
  hospitalId: Types.ObjectId;
}

// =====================================================
// VITAL SIGNS
// =====================================================

export interface CreateVitalInput {
  patientId: string;
  admissionId: string;

  recordedAt?: string;

  temperatureC?: number;
  pulseBpm?: number;
  respiratoryRate?: number;

  systolicBP?: number;
  diastolicBP?: number;

  spo2?: number;
  bloodGlucose?: number;

  weightKg?: number;
  heightCm?: number;

  painScore?: number;
  notes?: string;
}

// =====================================================
// NURSING NOTES
// =====================================================

export interface CreateNursingNoteInput {
  patientId: string;
  admissionId: string;

  note: string;

  category?: "GENERAL" | "ASSESSMENT" | "CARE_PLAN" | "HANDOVER" | "INCIDENT";

  notedAt?: string;
}

// =====================================================
// MEDICATION ADMINISTRATION - SINGLE
// =====================================================

export interface CreateMedicationAdministrationInput {
  patientId: string;
  admissionId: string;

  prescriptionId: string;
  medicineId: string;

  medicineName: string;
  dose: string;
  route: string;

  scheduledAt: string;
  administeredAt?: string;

  status: MedicationAdministrationStatus;

  reason?: string;
  notes?: string;
}

// =====================================================
// MEDICATION ADMINISTRATION - BULK
// =====================================================

/**
 * One medicine record inside a bulk request.
 *
 * patientId and admissionId are shared by the entire batch.
 */
export type BulkMedicationItemInput = Omit<
  CreateMedicationAdministrationInput,
  "patientId" | "admissionId"
>;

/**
 * Complete bulk medication administration request.
 */
export interface BulkMedicationAdministrationInput {
  patientId: string;
  admissionId: string;
  medicines: BulkMedicationItemInput[];
}

/**
 * Individual failed medicine information.
 */
export interface FailedMedicationAdministration {
  index: number;
  medicineId?: string;
  medicineName?: string;
  message: string;
  code?: number | string;
}

/**
 * Bulk medication administration service response.
 */
export interface BulkMedicationAdministrationResult {
  total: number;
  savedCount: number;
  failedCount: number;
  savedRecords: unknown[];
  failedRecords: FailedMedicationAdministration[];
}

// =====================================================
// INTAKE & OUTPUT
// =====================================================

export interface CreateIntakeOutputInput {
  patientId: string;
  admissionId: string;

  entryType: "INTAKE" | "OUTPUT";

  category: string;
  amountMl: number;

  recordedAt?: string;
  notes?: string;
}

// =====================================================
// NURSING TASK - CREATE
// =====================================================

export interface CreateNursingTaskInput {
  patientId: string;
  admissionId: string;

  title: string;
  description?: string;

  priority?: NursingTaskPriority;

  dueAt?: string;
  assignedTo?: string;
}

// =====================================================
// NURSING TASK - UPDATE
// =====================================================

export interface UpdateNursingTaskInput {
  status?: NursingTaskStatus;
  priority?: NursingTaskPriority;

  description?: string;

  dueAt?: string | null;
  assignedTo?: string | null;

  completionNotes?: string;
}

// =====================================================
// PATIENT OBSERVATIONS
// =====================================================

export interface CreateObservationInput {
  patientId: string;
  admissionId: string;

  title: string;
  details: string;

  severity?: "NORMAL" | "WARNING" | "CRITICAL";

  observedAt?: string;
}

// =====================================================
// DATE RANGE QUERY
// =====================================================

export interface DateRangeQuery {
  from?: string;
  to?: string;

  page?: number;
  limit?: number;
}

// =====================================================
// OBJECT ID HELPERS
// =====================================================

export const isObjectId = (value: unknown): value is string =>
  typeof value === "string" && Types.ObjectId.isValid(value);

export const toObjectId = (value: string): Types.ObjectId => new Types.ObjectId(value);
