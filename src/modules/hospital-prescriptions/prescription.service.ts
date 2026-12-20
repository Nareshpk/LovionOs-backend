import { Types } from "mongoose";

import Prescription from "./prescription.model";
import Hospital from "../hospitals/hospital.model";
import Consultation from "../hospital-consultations/consultation.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";

import { CreatePrescriptionInput, isValidObjectId } from "./prescription.validation";

// =====================================================
// ERROR HANDLER
// =====================================================

const createError = (message: string, statusCode = 400) => {
  const error = new Error(message) as Error & {
    statusCode: number;
  };

  error.statusCode = statusCode;
  return error;
};

// =====================================================
// GET HOSPITAL ID
// =====================================================

const getHospitalId = async (ownerId: string) => {
  if (!isValidObjectId(ownerId)) {
    throw createError("Invalid authenticated user", 401);
  }

  const hospital = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  }).select("_id");

  if (!hospital) {
    throw createError("Hospital not found for this user", 404);
  }

  return hospital._id;
};

// =====================================================
// GENERATE PRESCRIPTION NUMBER
// =====================================================

const generatePrescriptionNumber = () => {
  const date = new Date();

  const datePart = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("");

  const randomPart = Math.floor(100000 + Math.random() * 900000);

  return `RX-${datePart}-${randomPart}`;
};

// =====================================================
// VALIDATE CONSULTATION OWNERSHIP
// =====================================================

const validateConsultationOwnership = async (
  consultationId: string,
  patientId: string,
  doctorId: string,
  hospitalId: Types.ObjectId,
) => {
  if (
    !isValidObjectId(consultationId) ||
    !isValidObjectId(patientId) ||
    !isValidObjectId(doctorId)
  ) {
    throw createError("Invalid consultation, patient or doctor ID");
  }

  const consultation = await Consultation.findOne({
    _id: new Types.ObjectId(consultationId),
    hospitalId,
  }).select("_id patientId doctorId departmentId consultationDate");

  if (!consultation) {
    throw createError("Consultation not found in this hospital", 404);
  }

  if (
    String(consultation.patientId) !== String(patientId) ||
    String(consultation.doctorId) !== String(doctorId)
  ) {
    throw createError("Patient or doctor does not match the selected consultation");
  }

  return consultation;
};

// =====================================================
// CREATE PRESCRIPTION
// =====================================================

export const createPrescription = async (ownerId: string, payload: CreatePrescriptionInput) => {
  const hospitalId = await getHospitalId(ownerId);

  await validateConsultationOwnership(
    payload.consultationId,
    payload.patientId,
    payload.doctorId,
    hospitalId,
  );

  const prescription = await Prescription.create({
    hospitalId,

    consultationId: new Types.ObjectId(payload.consultationId),

    patientId: new Types.ObjectId(payload.patientId),

    doctorId: new Types.ObjectId(payload.doctorId),

    prescriptionNumber: generatePrescriptionNumber(),

    prescriptionDate: payload.prescriptionDate ? new Date(payload.prescriptionDate) : new Date(),

    diagnosis: payload.diagnosis || [],

    medicines: payload.medicines.map((medicine) => ({
      ...medicine,

      medicineId: medicine.medicineId ? new Types.ObjectId(medicine.medicineId) : undefined,

      foodTiming: medicine.foodTiming || "ANY_TIME",
    })),

    generalInstructions: payload.generalInstructions,

    followUpDate: payload.followUpDate ? new Date(payload.followUpDate) : undefined,

    status: payload.status || "ACTIVE",

    createdBy: new Types.ObjectId(ownerId),
  });

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "PRESCRIPTIONS",
    event: "CREATE",
    recordId: String(prescription._id),
    recordNumber: prescription.prescriptionNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "New Prescription",
    message: `Prescription ${prescription.prescriptionNumber} was created.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/prescriptions/${prescription._id}`,
    assignedDoctorId: String(prescription.doctorId),
    metadata: {
      patientId: String(prescription.patientId),
      consultationId: String(prescription.consultationId),
    },
  });

  return prescription;
};

// =====================================================
// GET PRESCRIPTIONS
// =====================================================

export const getPrescriptions = async (
  ownerId: string,
  filters: {
    page: number;
    limit: number;
    search?: string;
    status?: string;
    patientId?: string;
    doctorId?: string;
    fromDate?: string;
    toDate?: string;
  },
) => {
  const hospitalId = await getHospitalId(ownerId);

  const { page, limit, search, status, patientId, doctorId, fromDate, toDate } = filters;

  const query: Record<string, any> = { hospitalId };

  if (status) query.status = status;

  if (patientId) {
    query.patientId = new Types.ObjectId(patientId);
  }

  if (doctorId) {
    query.doctorId = new Types.ObjectId(doctorId);
  }

  if (fromDate || toDate) {
    query.prescriptionDate = {};

    if (fromDate) {
      query.prescriptionDate.$gte = new Date(fromDate);
    }

    if (toDate) {
      query.prescriptionDate.$lte = new Date(`${toDate}T23:59:59.999`);
    }
  }

  if (search?.trim()) {
    query.prescriptionNumber = {
      $regex: search.trim(),
      $options: "i",
    };
  }

  const currentPage = Math.max(1, page || 1);
  const currentLimit = Math.min(100, Math.max(1, limit || 10));
  const skip = (currentPage - 1) * currentLimit;

  const [prescriptions, total] = await Promise.all([
    Prescription.find(query)
      .select(
        "_id prescriptionNumber hospitalId consultationId patientId doctorId prescriptionDate diagnosis medicines generalInstructions followUpDate status createdAt updatedAt",
      )
      .populate({
        path: "patientId",
        select: "_id uhid firstName lastName phone gender",
      })
      .populate({
        path: "doctorId",
        select: "_id doctorCode firstName lastName specialization qualification phone",
      })
      .populate({
        path: "consultationId",
        select: "_id consultationDate chiefComplaint diagnosis status",
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(currentLimit)
      .lean(),

    Prescription.countDocuments(query),
  ]);

  return {
    data: prescriptions,
    pagination: {
      total,
      page: currentPage,
      limit: currentLimit,
      totalPages: Math.ceil(total / currentLimit),
    },
  };
};

// =====================================================
// GET PRESCRIPTION BY ID
// =====================================================

export const getPrescriptionById = async (ownerId: string, id: string) => {
  const hospitalId = await getHospitalId(ownerId);

  if (!isValidObjectId(id)) {
    throw createError("Invalid prescription ID");
  }

  const prescription = await Prescription.findOne({
    _id: new Types.ObjectId(id),
    hospitalId,
  })
    .populate("patientId")
    .populate("doctorId")
    .populate("consultationId")
    .lean();

  if (!prescription) {
    throw createError("Prescription not found", 404);
  }

  return prescription;
};

// =====================================================
// UPDATE PRESCRIPTION
// =====================================================

export const updatePrescription = async (
  ownerId: string,
  prescriptionId: string,
  payload: Partial<CreatePrescriptionInput>,
) => {
  const hospitalId = await getHospitalId(ownerId);

  if (!isValidObjectId(prescriptionId)) {
    throw createError("Invalid prescription ID");
  }

  const prescription = await Prescription.findOne({
    _id: new Types.ObjectId(prescriptionId),
    hospitalId,
  });

  if (!prescription) {
    throw createError("Prescription not found", 404);
  }

  if (prescription.status === "COMPLETED" || prescription.status === "CANCELLED") {
    throw createError("Completed or cancelled prescriptions cannot be edited", 409);
  }

  const consultationId = payload.consultationId || String(prescription.consultationId);

  const patientId = payload.patientId || String(prescription.patientId);

  const doctorId = payload.doctorId || String(prescription.doctorId);

  await validateConsultationOwnership(consultationId, patientId, doctorId, hospitalId);

  if (payload.consultationId) {
    prescription.consultationId = new Types.ObjectId(payload.consultationId);
  }

  if (payload.patientId) {
    prescription.patientId = new Types.ObjectId(payload.patientId);
  }

  if (payload.doctorId) {
    prescription.doctorId = new Types.ObjectId(payload.doctorId);
  }

  if (payload.prescriptionDate) {
    prescription.prescriptionDate = new Date(payload.prescriptionDate);
  }

  if (payload.diagnosis !== undefined) {
    prescription.diagnosis = payload.diagnosis;
  }

  if (payload.medicines !== undefined) {
    prescription.medicines = payload.medicines.map((medicine) => ({
      ...medicine,

      medicineId: medicine.medicineId ? new Types.ObjectId(medicine.medicineId) : undefined,

      foodTiming: medicine.foodTiming || "ANY_TIME",
    })) as any;
  }

  if (payload.generalInstructions !== undefined) {
    prescription.generalInstructions = payload.generalInstructions;
  }

  if (payload.followUpDate !== undefined) {
    prescription.followUpDate = payload.followUpDate ? new Date(payload.followUpDate) : undefined;
  }

  if (payload.status) {
    prescription.status = payload.status;
  }

  prescription.updatedBy = new Types.ObjectId(ownerId);

  await prescription.save();

  return Prescription.findById(prescription._id)
    .populate("patientId")
    .populate("doctorId")
    .populate("consultationId")
    .lean();
};

// =====================================================
// DELETE PRESCRIPTION
// =====================================================

export const deletePrescription = async (ownerId: string, prescriptionId: string) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidObjectId(prescriptionId)) throw createError("Invalid prescription ID", 400);

  const prescription = await Prescription.findOne({
    _id: new Types.ObjectId(prescriptionId),
    hospitalId,
  });
  if (!prescription) throw createError("Prescription not found", 404);
  if (prescription.status === "COMPLETED") {
    throw createError("Completed prescriptions cannot be deleted", 409);
  }

  await prescription.deleteOne();

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "PRESCRIPTIONS",
    event: "DELETE",
    recordId: prescriptionId,
    recordNumber: prescription.prescriptionNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Prescription Deleted",
    message: `Prescription ${prescription.prescriptionNumber} was deleted.`,
    priority: "HIGH",
    actionUrl: "/dashboard/hospital/prescriptions",
    assignedDoctorId: String(prescription.doctorId),
  });

  return { message: "Prescription deleted successfully" };
};
