import { Types } from "mongoose";

const FOOD_TIMINGS = ["BEFORE_FOOD", "AFTER_FOOD", "WITH_FOOD", "ANY_TIME"] as const;

const PRESCRIPTION_STATUSES = ["DRAFT", "ACTIVE", "COMPLETED", "CANCELLED"] as const;

export interface PrescriptionMedicineInput {
  medicineId?: string;
  medicineName: string;
  genericName?: string;
  strength?: string;
  dosage: string;
  route?: string;
  frequency: string;
  durationDays: number;
  quantity: number;
  foodTiming?: (typeof FOOD_TIMINGS)[number];
  instructions?: string;
}

export interface CreatePrescriptionInput {
  consultationId: string;
  patientId: string;
  doctorId: string;
  prescriptionDate?: string;
  diagnosis?: string[];
  medicines: PrescriptionMedicineInput[];
  generalInstructions?: string;
  followUpDate?: string;
  status?: (typeof PRESCRIPTION_STATUSES)[number];
}

export const isValidObjectId = (value: unknown): value is string => {
  return (
    typeof value === "string" &&
    Types.ObjectId.isValid(value) &&
    new Types.ObjectId(value).toString() === value.toLowerCase()
  );
};

const isValidDate = (value: string): boolean => {
  return !Number.isNaN(new Date(value).getTime());
};

export const validatePrescription = (body: any, isUpdate = false): string[] => {
  const errors: string[] = [];

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return ["Request body must be a valid object"];
  }

  if (!isUpdate || body.consultationId !== undefined) {
    if (!isValidObjectId(body.consultationId)) {
      errors.push("Valid consultationId is required");
    }
  }

  if (!isUpdate || body.patientId !== undefined) {
    if (!isValidObjectId(body.patientId)) {
      errors.push("Valid patientId is required");
    }
  }

  if (!isUpdate || body.doctorId !== undefined) {
    if (!isValidObjectId(body.doctorId)) {
      errors.push("Valid doctorId is required");
    }
  }

  if (!isUpdate || body.medicines !== undefined) {
    if (!Array.isArray(body.medicines) || body.medicines.length === 0) {
      errors.push("At least one medicine is required");
    } else {
      body.medicines.forEach((medicine: any, index: number) => {
        const prefix = `Medicine ${index + 1}`;

        if (!medicine || typeof medicine !== "object") {
          errors.push(`${prefix} must be a valid object`);
          return;
        }

        if (medicine.medicineId !== undefined && !isValidObjectId(medicine.medicineId)) {
          errors.push(`${prefix}: Invalid medicineId`);
        }

        if (typeof medicine.medicineName !== "string" || !medicine.medicineName.trim()) {
          errors.push(`${prefix}: medicineName is required`);
        }

        if (typeof medicine.dosage !== "string" || !medicine.dosage.trim()) {
          errors.push(`${prefix}: dosage is required`);
        }

        if (typeof medicine.frequency !== "string" || !medicine.frequency.trim()) {
          errors.push(`${prefix}: frequency is required`);
        }

        if (!Number.isInteger(medicine.durationDays) || medicine.durationDays < 1) {
          errors.push(`${prefix}: durationDays must be at least 1`);
        }

        if (!Number.isInteger(medicine.quantity) || medicine.quantity < 1) {
          errors.push(`${prefix}: quantity must be at least 1`);
        }

        if (medicine.foodTiming !== undefined && !FOOD_TIMINGS.includes(medicine.foodTiming)) {
          errors.push(`${prefix}: Invalid foodTiming`);
        }
      });
    }
  }

  if (
    body.prescriptionDate !== undefined &&
    (typeof body.prescriptionDate !== "string" || !isValidDate(body.prescriptionDate))
  ) {
    errors.push("Invalid prescriptionDate");
  }

  if (
    body.followUpDate !== undefined &&
    body.followUpDate !== null &&
    (typeof body.followUpDate !== "string" || !isValidDate(body.followUpDate))
  ) {
    errors.push("Invalid followUpDate");
  }

  if (
    body.diagnosis !== undefined &&
    (!Array.isArray(body.diagnosis) ||
      body.diagnosis.some((item: unknown) => typeof item !== "string"))
  ) {
    errors.push("diagnosis must be an array of strings");
  }

  if (body.status !== undefined && !PRESCRIPTION_STATUSES.includes(body.status)) {
    errors.push("Invalid prescription status");
  }

  return errors;
};
