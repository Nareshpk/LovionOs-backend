import { Types } from "mongoose";

import OPDRegistration from "./opd-registration.model";
import Hospital from "../hospitals/hospital.model";
import HospitalPatient from "../hospital-patients/patient.model";
import HospitalDoctor from "../hospital-doctors/doctor.model";

import { CreateOPDRegistrationInput, isValidObjectId } from "./opd-registration.validation";

import { notifyOPDRegistrationChanged } from "../notifications/notification.service";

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
// SAFE OPD NOTIFICATION
// =====================================================

type OPDNotificationEvent = "CREATED" | "UPDATED" | "CANCELLED";

const sendOPDNotification = async (input: {
  hospitalId: string;
  registrationId: string;
  registrationNumber: string;
  patientId: string;
  doctorId: string;
  senderId: string;
  event: OPDNotificationEvent;
}) => {
  try {
    await notifyOPDRegistrationChanged(input);
  } catch (error) {
    console.error("OPD notification failed:", error);
  }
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
// GENERATE OPD REGISTRATION NUMBER
// =====================================================

const generateRegistrationNumber = () => {
  const date = new Date();

  const datePart = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("");

  const randomPart = Math.floor(100000 + Math.random() * 900000);

  return `OPD-${datePart}-${randomPart}`;
};

// =====================================================
// VALIDATE PATIENT AND DOCTOR OWNERSHIP
// =====================================================

const validatePatientAndDoctor = async (
  patientId: string,
  doctorId: string,
  hospitalId: Types.ObjectId,
) => {
  if (!isValidObjectId(patientId)) {
    throw createError("Invalid patient ID");
  }

  if (!isValidObjectId(doctorId)) {
    throw createError("Invalid doctor ID");
  }

  const [patient, doctor] = await Promise.all([
    HospitalPatient.findOne({
      _id: new Types.ObjectId(patientId),
      hospitalId,
    }).select("_id uhid firstName lastName phone status"),

    HospitalDoctor.findOne({
      _id: new Types.ObjectId(doctorId),
      hospitalId,
    }).select("_id doctorCode firstName lastName specialization status"),
  ]);

  if (!patient) {
    throw createError("Patient not found in this hospital", 404);
  }

  if (!doctor) {
    throw createError("Doctor not found in this hospital", 404);
  }

  return { patient, doctor };
};

// =====================================================
// CREATE OPD REGISTRATION
// =====================================================

export const createOPDRegistration = async (
  ownerId: string,
  payload: CreateOPDRegistrationInput,
) => {
  const hospitalId = await getHospitalId(ownerId);

  await validatePatientAndDoctor(payload.patientId, payload.doctorId, hospitalId);

  const registration = await OPDRegistration.create({
    hospitalId,
    patientId: new Types.ObjectId(payload.patientId),
    doctorId: new Types.ObjectId(payload.doctorId),
    registrationNumber: generateRegistrationNumber(),
    registrationDate: payload.registrationDate ? new Date(payload.registrationDate) : new Date(),
    visitType: payload.visitType || "WALK_IN",
    departmentName: payload.departmentName?.trim(),
    chiefComplaint: payload.chiefComplaint?.trim(),
    priority: payload.priority || "NORMAL",
    status: "REGISTERED",
    notes: payload.notes?.trim(),
    createdBy: new Types.ObjectId(ownerId),
  });

  // Send notification to Super Admin, Hospital Admin and assigned Doctor.
  await sendOPDNotification({
    hospitalId: String(hospitalId),
    registrationId: String(registration._id),
    registrationNumber: registration.registrationNumber,
    patientId: String(registration.patientId),
    doctorId: String(registration.doctorId),
    senderId: ownerId,
    event: "CREATED",
  });

  return OPDRegistration.findOne({
    _id: registration._id,
    hospitalId,
  })
    .populate({
      path: "patientId",
      select: "_id uhid firstName lastName phone gender",
    })
    .populate({
      path: "doctorId",
      select: "_id doctorCode firstName lastName specialization qualification",
    })
    .lean();
};

// =====================================================
// GET OPD REGISTRATIONS
// =====================================================

export const getOPDRegistrations = async (
  ownerId: string,
  filters: {
    page: number;
    limit: number;
    search?: string;
    status?: string;
    patientId?: string;
    doctorId?: string;
    visitType?: string;
    priority?: string;
    fromDate?: string;
    toDate?: string;
  },
) => {
  const hospitalId = await getHospitalId(ownerId);

  const {
    page,
    limit,
    search,
    status,
    patientId,
    doctorId,
    visitType,
    priority,
    fromDate,
    toDate,
  } = filters;

  const query: Record<string, any> = { hospitalId };

  if (status) query.status = status;
  if (visitType) query.visitType = visitType;
  if (priority) query.priority = priority;

  if (patientId) {
    if (!isValidObjectId(patientId)) {
      throw createError("Invalid patient ID");
    }

    query.patientId = new Types.ObjectId(patientId);
  }

  if (doctorId) {
    if (!isValidObjectId(doctorId)) {
      throw createError("Invalid doctor ID");
    }

    query.doctorId = new Types.ObjectId(doctorId);
  }

  if (fromDate || toDate) {
    query.registrationDate = {};

    if (fromDate) {
      const from = new Date(fromDate);

      if (Number.isNaN(from.getTime())) {
        throw createError("Invalid fromDate");
      }

      query.registrationDate.$gte = from;
    }

    if (toDate) {
      const to = new Date(`${toDate}T23:59:59.999`);

      if (Number.isNaN(to.getTime())) {
        throw createError("Invalid toDate");
      }

      query.registrationDate.$lte = to;
    }
  }

  if (search?.trim()) {
    const searchRegex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

    const matchingPatients = await HospitalPatient.find({
      hospitalId,
      $or: [
        { uhid: searchRegex },
        { firstName: searchRegex },
        { lastName: searchRegex },
        { phone: searchRegex },
      ],
    }).select("_id");

    const patientIds = matchingPatients.map((patient) => patient._id);

    query.$or = [{ registrationNumber: searchRegex }, { patientId: { $in: patientIds } }];
  }

  const currentPage = Math.max(1, page || 1);
  const currentLimit = Math.min(100, Math.max(1, limit || 10));
  const skip = (currentPage - 1) * currentLimit;

  const [registrations, total] = await Promise.all([
    OPDRegistration.find(query)
      .populate({
        path: "patientId",
        select: "_id uhid firstName lastName phone gender",
      })
      .populate({
        path: "doctorId",
        select: "_id doctorCode firstName lastName specialization qualification",
      })
      .sort({ registrationDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(currentLimit)
      .lean(),

    OPDRegistration.countDocuments(query),
  ]);

  return {
    data: registrations,
    pagination: {
      total,
      page: currentPage,
      limit: currentLimit,
      totalPages: Math.ceil(total / currentLimit),
    },
  };
};

// =====================================================
// GET OPD REGISTRATION BY ID
// =====================================================

export const getOPDRegistrationById = async (ownerId: string, registrationId: string) => {
  const hospitalId = await getHospitalId(ownerId);

  if (!isValidObjectId(registrationId)) {
    throw createError("Invalid OPD registration ID");
  }

  const registration = await OPDRegistration.findOne({
    _id: new Types.ObjectId(registrationId),
    hospitalId,
  })
    .populate("patientId")
    .populate("doctorId")
    .lean();

  if (!registration) {
    throw createError("OPD registration not found", 404);
  }

  return registration;
};

// =====================================================
// UPDATE OPD REGISTRATION
// =====================================================

export const updateOPDRegistration = async (
  ownerId: string,
  registrationId: string,
  payload: Partial<CreateOPDRegistrationInput> & {
    status?: "REGISTERED" | "CANCELLED";
  },
) => {
  const hospitalId = await getHospitalId(ownerId);

  if (!isValidObjectId(registrationId)) {
    throw createError("Invalid OPD registration ID");
  }

  const registration = await OPDRegistration.findOne({
    _id: new Types.ObjectId(registrationId),
    hospitalId,
  });

  if (!registration) {
    throw createError("OPD registration not found", 404);
  }

  if (registration.status === "CANCELLED") {
    throw createError("Cancelled OPD registrations cannot be edited", 409);
  }

  const patientId = payload.patientId || String(registration.patientId);

  const doctorId = payload.doctorId || String(registration.doctorId);

  await validatePatientAndDoctor(patientId, doctorId, hospitalId);

  if (payload.patientId) {
    registration.patientId = new Types.ObjectId(payload.patientId);
  }

  if (payload.doctorId) {
    registration.doctorId = new Types.ObjectId(payload.doctorId);
  }

  if (payload.registrationDate) {
    registration.registrationDate = new Date(payload.registrationDate);
  }

  if (payload.visitType !== undefined) {
    registration.visitType = payload.visitType;
  }

  if (payload.departmentName !== undefined) {
    registration.departmentName = payload.departmentName.trim();
  }

  if (payload.chiefComplaint !== undefined) {
    registration.chiefComplaint = payload.chiefComplaint.trim();
  }

  if (payload.priority !== undefined) {
    registration.priority = payload.priority;
  }

  if (payload.notes !== undefined) {
    registration.notes = payload.notes.trim();
  }

  if (payload.status !== undefined) {
    registration.status = payload.status;
  }

  registration.updatedBy = new Types.ObjectId(ownerId);

  await registration.save();

  // If update changes status to CANCELLED, send cancellation notification.
  const event: OPDNotificationEvent = registration.status === "CANCELLED" ? "CANCELLED" : "UPDATED";

  await sendOPDNotification({
    hospitalId: String(hospitalId),
    registrationId: String(registration._id),
    registrationNumber: registration.registrationNumber,
    patientId: String(registration.patientId),
    doctorId: String(registration.doctorId),
    senderId: ownerId,
    event,
  });

  return OPDRegistration.findOne({
    _id: registration._id,
    hospitalId,
  })
    .populate("patientId")
    .populate("doctorId")
    .lean();
};

// =====================================================
// CANCEL OPD REGISTRATION
// =====================================================

export const cancelOPDRegistration = async (ownerId: string, registrationId: string) => {
  const hospitalId = await getHospitalId(ownerId);

  if (!isValidObjectId(registrationId)) {
    throw createError("Invalid OPD registration ID");
  }

  const registration = await OPDRegistration.findOne({
    _id: new Types.ObjectId(registrationId),
    hospitalId,
  });

  if (!registration) {
    throw createError("OPD registration not found", 404);
  }

  if (registration.status === "CANCELLED") {
    throw createError("OPD registration is already cancelled", 409);
  }

  registration.status = "CANCELLED";
  registration.updatedBy = new Types.ObjectId(ownerId);

  await registration.save();

  // Send cancellation notification.
  await sendOPDNotification({
    hospitalId: String(hospitalId),
    registrationId: String(registration._id),
    registrationNumber: registration.registrationNumber,
    patientId: String(registration.patientId),
    doctorId: String(registration.doctorId),
    senderId: ownerId,
    event: "CANCELLED",
  });

  return {
    message: "OPD registration cancelled successfully",
    data: registration,
  };
};
