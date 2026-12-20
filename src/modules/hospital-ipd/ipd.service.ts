import { Types } from "mongoose";

import Hospital from "../hospitals/hospital.model";

import HospitalPatient from "../hospital-patients/patient.model";

import HospitalDoctor from "../hospital-doctors/doctor.model";

import HospitalWard from "../hospital-wards/ward.model";

import HospitalRoom from "../hospital-rooms/room.model";

import HospitalBed from "../hospital-beds/bed.model";

import { IPDAdmission, IPDBedTransfer, type IPDAdmissionType } from "./ipd.models";

import type {
  CreateIPDAdmissionInput,
  TransferIPDBedInput,
  DischargeIPDInput,
} from "./ipd.validation";
import EmergencyIPDRequest from "../hospital-emergency-ipd-request/emergency-ipd-request.model";
import { completeEmergencyIPDRequest } from "../hospital-emergency-ipd-request/emergency-ipd-request.service";
import { notifyModuleEventSafely } from "../notifications/notification.service";

class HttpError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);

    this.name = "HttpError";

    this.statusCode = statusCode;
  }
}

// =====================================================

// OBJECT ID VALIDATION

// =====================================================

function assertObjectId(id: unknown, label: string): asserts id is string {
  if (typeof id !== "string" || !/^[a-fA-F0-9]{24}$/.test(id)) {
    throw new HttpError(`Invalid ${label}.`, 400);
  }
}

// =====================================================

// HOSPITAL

// =====================================================

async function getOwnerHospital(ownerId: string) {
  assertObjectId(ownerId, "authenticated user ID");

  const hospital = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  }).select("_id");

  if (!hospital) {
    throw new HttpError("Hospital profile not found for this user.", 404);
  }

  return hospital;
}

// =====================================================

// HELPERS

// =====================================================

function generateAdmissionNumber() {
  const date = new Date();

  const year = date.getFullYear();

  const month = String(date.getMonth() + 1).padStart(2, "0");

  const day = String(date.getDate()).padStart(2, "0");

  const suffix = new Types.ObjectId().toString().slice(-6).toUpperCase();

  return `IPD-${year}${month}${day}-${suffix}`;
}

async function validatePatient(patientId: string, hospitalId: Types.ObjectId) {
  assertObjectId(patientId, "patientId");

  const patient = await HospitalPatient.findOne({
    _id: new Types.ObjectId(patientId),

    hospitalId,
  }).select("_id firstName lastName uhid");

  if (!patient) {
    throw new HttpError("Patient not found in this hospital.", 404);
  }

  return patient;
}

async function validateDoctor(doctorId: string | undefined, hospitalId: Types.ObjectId) {
  if (!doctorId) return null;

  assertObjectId(doctorId, "doctorId");

  const doctor = await HospitalDoctor.findOne({
    _id: new Types.ObjectId(doctorId),

    hospitalId,
  }).select("_id firstName lastName doctorCode specialization");

  if (!doctor) {
    throw new HttpError("Doctor not found in this hospital.", 404);
  }

  return doctor;
}

async function validateLocation(
  wardId: string,

  roomId: string,

  bedId: string,

  hospitalId: Types.ObjectId,
) {
  assertObjectId(wardId, "wardId");

  assertObjectId(roomId, "roomId");

  assertObjectId(bedId, "bedId");

  const [ward, room, bed] = await Promise.all([
    HospitalWard.findOne({
      _id: new Types.ObjectId(wardId),

      hospitalId,

      status: "ACTIVE",
    }).select("_id wardName wardCode floor"),

    HospitalRoom.findOne({
      _id: new Types.ObjectId(roomId),

      hospitalId,

      wardId: new Types.ObjectId(wardId),

      status: "ACTIVE",
    }).select("_id roomNumber roomType floor wardId"),

    HospitalBed.findOne({
      _id: new Types.ObjectId(bedId),

      hospitalId,

      wardId: new Types.ObjectId(wardId),
    }).select("_id bedNumber bedCode bedType roomNumber floor status wardId"),
  ]);

  if (!ward) throw new HttpError("Active ward not found.", 404);

  if (!room) {
    throw new HttpError("Active room not found in the selected ward.", 404);
  }

  if (!bed) {
    throw new HttpError("Bed not found in the selected ward.", 404);
  }

  if (
    String(bed.roomNumber || "")
      .trim()

      .toUpperCase() !== String(room.roomNumber).trim().toUpperCase()
  ) {
    throw new HttpError("Selected bed does not belong to the selected room.", 400);
  }

  if (bed.status !== "AVAILABLE") {
    throw new HttpError(`Selected bed is not available. Current status: ${bed.status}.`, 409);
  }

  return { ward, room, bed };
}

async function populateAdmission(admission: any) {
  return admission.populate([
    { path: "patientId" },

    { path: "doctorId" },

    { path: "wardId" },

    { path: "roomId" },

    { path: "bedId" },
  ]);
}

// =====================================================

// CREATE ADMISSION

// =====================================================

export async function createIPDAdmission(
  ownerId: string,

  input: CreateIPDAdmissionInput,
) {
  const hospital = await getOwnerHospital(ownerId);

  let emergencyRequest: any = null;

  let emergencyId: Types.ObjectId | null = null;

  if (input.emergencyRequestId) {
    assertObjectId(input.emergencyRequestId, "emergencyRequestId");

    emergencyRequest = await EmergencyIPDRequest.findOne({
      _id: new Types.ObjectId(input.emergencyRequestId),

      hospitalId: hospital._id,
    });

    if (!emergencyRequest) {
      throw new HttpError("Emergency IPD request not found.", 404);
    }

    if (emergencyRequest.status !== "ACCEPTED") {
      throw new HttpError("Only accepted Emergency IPD requests can be admitted.", 409);
    }

    if (String(emergencyRequest.patientId) !== input.patientId) {
      throw new HttpError("Patient does not match the Emergency IPD request.", 400);
    }

    if (
      emergencyRequest.doctorId &&
      input.doctorId &&
      String(emergencyRequest.doctorId) !== input.doctorId
    ) {
      throw new HttpError("Doctor does not match the Emergency IPD request.", 400);
    }

    emergencyId = emergencyRequest.emergencyId as Types.ObjectId;

    if (input.emergencyId && String(emergencyId) !== input.emergencyId) {
      throw new HttpError("Emergency ID does not match the accepted request.", 400);
    }
  } else if (input.emergencyId) {
    assertObjectId(input.emergencyId, "emergencyId");

    emergencyId = new Types.ObjectId(input.emergencyId);
  }

  const patient = await validatePatient(input.patientId, hospital._id);

  const effectiveDoctorId =
    input.doctorId || (emergencyRequest?.doctorId ? String(emergencyRequest.doctorId) : undefined);

  const doctor = await validateDoctor(effectiveDoctorId, hospital._id);

  const { ward, room, bed } = await validateLocation(
    input.wardId,
    input.roomId,
    input.bedId,
    hospital._id,
  );

  const existingAdmission = await IPDAdmission.findOne({
    hospitalId: hospital._id,

    patientId: patient._id,

    status: "ADMITTED",
  }).select("_id admissionNumber");

  if (existingAdmission) {
    throw new HttpError(
      `This patient already has an active admission (${existingAdmission.admissionNumber}).`,

      409,
    );
  }

  const claimedBed = await HospitalBed.findOneAndUpdate(
    {
      _id: bed._id,

      hospitalId: hospital._id,

      wardId: ward._id,

      status: "AVAILABLE",
    },

    { $set: { status: "OCCUPIED" } },

    { new: true },
  );

  if (!claimedBed) {
    throw new HttpError("This bed is no longer available. Please select another bed.", 409);
  }

  let admissionCreated = false;

  try {
    const admission = await IPDAdmission.create({
      hospitalId: hospital._id,

      admissionNumber: generateAdmissionNumber(),

      patientId: patient._id,

      doctorId: doctor?._id || null,

      emergencyId,
      emergencyRequestId: emergencyRequest?._id || null,

      admissionDate: input.admissionDate || new Date(),

      admissionType: input.admissionType as IPDAdmissionType,

      admissionReason: input.admissionReason.trim(),

      diagnosis: input.diagnosis || [],

      notes: input.notes || "",

      wardId: ward._id,

      roomId: room._id,

      bedId: claimedBed._id,

      status: "ADMITTED",
    });

    admissionCreated = true;

    if (emergencyRequest) {
      try {
        await completeEmergencyIPDRequest(
          ownerId,

          String(emergencyRequest._id),

          String(admission._id),
        );
      } catch (completionError) {
        console.error("Emergency IPD request completion failed; reconciliation required.", {
          emergencyRequestId: String(emergencyRequest._id),

          admissionId: String(admission._id),

          error: completionError,
        });

        throw new HttpError(
          `Admission ${admission.admissionNumber} was created, but Emergency request completion failed. Do not create another admission; reconcile this request.`,

          500,
        );
      }
    }

    await notifyModuleEventSafely({
      hospitalId: String(hospital._id),
      module: "IPD_MANAGEMENT",
      event: "CREATE",
      recordId: String(admission._id),
      recordNumber: admission.admissionNumber,
      senderId: ownerId,
      senderType: "HOSPITAL_USER",
      title: "New IPD Admission",
      message: `IPD admission ${admission.admissionNumber} was created.`,
      priority: "HIGH",
      actionUrl: `/dashboard/hospital/ipd/${admission._id}`,
      assignedDoctorId: admission.doctorId ? String(admission.doctorId) : undefined,
      metadata: {
        patientId: String(admission.patientId),
        admissionNumber: admission.admissionNumber,
      },
    });

    return populateAdmission(admission);
  } catch (error) {
    // Once an admission exists, never release its bed in this catch block.

    if (!admissionCreated) {
      await HospitalBed.updateOne(
        { _id: claimedBed._id, hospitalId: hospital._id, status: "OCCUPIED" },

        { $set: { status: "AVAILABLE" } },
      );
    }

    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: number }).code === 11000
    ) {
      throw new HttpError("Admission number or emergency admission already exists.", 409);
    }

    throw error;
  }
}

// GET ADMISSIONS

// =====================================================

export interface IPDAdmissionFilters {
  page?: number;

  limit?: number;

  search?: string;

  status?: string;

  admissionType?: string;

  fromDate?: string;

  toDate?: string;
}

export async function getIPDAdmissions(ownerId: string, filters: IPDAdmissionFilters = {}) {
  const hospital = await getOwnerHospital(ownerId);

  const page = Math.max(1, Math.floor(Number(filters.page) || 1));

  const limit = Math.min(100, Math.max(1, Math.floor(Number(filters.limit) || 10)));

  const query: Record<string, any> = {
    hospitalId: hospital._id,
  };

  if (filters.status) query.status = filters.status;

  if (filters.admissionType) query.admissionType = filters.admissionType;

  if (filters.fromDate || filters.toDate) {
    const admissionDate: Record<string, Date> = {};

    if (filters.fromDate) {
      const from = new Date(filters.fromDate);

      if (Number.isNaN(from.getTime())) {
        throw new HttpError("Invalid fromDate.");
      }

      admissionDate.$gte = from;
    }

    if (filters.toDate) {
      const to = new Date(filters.toDate);

      if (Number.isNaN(to.getTime())) {
        throw new HttpError("Invalid toDate.");
      }

      to.setHours(23, 59, 59, 999);

      admissionDate.$lte = to;
    }

    query.admissionDate = admissionDate;
  }

  if (filters.search?.trim()) {
    const escaped = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const regex = new RegExp(escaped, "i");

    const patients = await HospitalPatient.find({
      hospitalId: hospital._id,

      $or: [{ firstName: regex }, { lastName: regex }, { uhid: regex }, { phone: regex }],
    }).select("_id");

    query.$or = [
      { admissionNumber: regex },

      { patientId: { $in: patients.map((patient) => patient._id) } },
    ];
  }

  const [admissions, total] = await Promise.all([
    IPDAdmission.find(query)

      .populate("patientId")

      .populate("doctorId")

      .populate("wardId")

      .populate("roomId")

      .populate("bedId")

      .sort({ admissionDate: -1 })

      .skip((page - 1) * limit)

      .limit(limit),

    IPDAdmission.countDocuments(query),
  ]);

  return {
    admissions,

    pagination: {
      total,

      page,

      limit,

      totalPages: Math.ceil(total / limit),
    },
  };
}

// =====================================================

// GET ADMISSION BY ID

// =====================================================

export async function getAdmittedIPDPatients(ownerId: string) {
  const hospital = await getOwnerHospital(ownerId);

  const admissions = await IPDAdmission.find({
    hospitalId: hospital._id,
    status: "ADMITTED",
  })
    .populate("patientId")
    .populate("doctorId")
    .populate("wardId")
    .populate("roomId")
    .populate("bedId")
    .sort({ createdAt: -1 });

  return admissions;
}

// =====================================================

// TRANSFER BED

// =====================================================

export async function transferIPDBed(
  ownerId: string,

  admissionId: string,

  input: TransferIPDBedInput,
) {
  const hospital = await getOwnerHospital(ownerId);

  assertObjectId(admissionId, "admissionId");

  const admission = await IPDAdmission.findOne({
    _id: new Types.ObjectId(admissionId),

    hospitalId: hospital._id,

    status: "ADMITTED",
  });

  if (!admission) {
    throw new HttpError("Active IPD admission not found.", 404);
  }

  const { ward, room, bed } = await validateLocation(
    input.wardId,

    input.roomId,

    input.bedId,

    hospital._id,
  );

  if (String(bed._id) === String(admission.bedId)) {
    throw new HttpError("Patient is already assigned to this bed.", 400);
  }

  const targetBed = await HospitalBed.findOneAndUpdate(
    {
      _id: bed._id,

      hospitalId: hospital._id,

      status: "AVAILABLE",
    },

    {
      $set: { status: "OCCUPIED" },
    },

    { new: true },
  );

  if (!targetBed) {
    throw new HttpError("Target bed is no longer available.", 409);
  }

  const oldBedId = admission.bedId;

  const oldWardId = admission.wardId;

  const oldRoomId = admission.roomId;

  try {
    admission.wardId = ward._id;

    admission.roomId = room._id;

    admission.bedId = targetBed._id;

    await admission.save();

    await IPDBedTransfer.create({
      hospitalId: hospital._id,

      admissionId: admission._id,

      patientId: admission.patientId,

      fromWardId: oldWardId,

      fromRoomId: oldRoomId,

      fromBedId: oldBedId,

      toWardId: ward._id,

      toRoomId: room._id,

      toBedId: targetBed._id,

      transferDate: input.transferDate || new Date(),

      reason: input.reason.trim(),

      notes: input.notes || "",

      transferredBy: new Types.ObjectId(ownerId),
    });

    const released = await HospitalBed.updateOne(
      {
        _id: oldBedId,

        hospitalId: hospital._id,

        status: "OCCUPIED",
      },

      {
        $set: { status: "AVAILABLE" },
      },
    );

    if (released.modifiedCount !== 1) {
      throw new HttpError(
        "Transfer saved, but the previous bed could not be released. Please review this admission.",

        409,
      );
    }

    await notifyModuleEventSafely({
      hospitalId: String(hospital._id),
      module: "IPD_MANAGEMENT",
      event: "REASSIGN",
      recordId: String(admission._id),
      recordNumber: admission.admissionNumber,
      senderId: ownerId,
      senderType: "HOSPITAL_USER",
      title: "IPD Bed Transferred",
      message: `IPD admission ${admission.admissionNumber} was transferred to another bed.`,
      priority: "HIGH",
      actionUrl: `/dashboard/hospital/ipd/${admission._id}`,
      assignedDoctorId: admission.doctorId ? String(admission.doctorId) : undefined,
      metadata: {
        patientId: String(admission.patientId),
        fromBedId: String(oldBedId),
        toBedId: String(targetBed._id),
      },
    });

    return populateAdmission(admission);
  } catch (error) {
    const currentAdmission = await IPDAdmission.findById(admission._id).select("bedId");

    if (!currentAdmission || String(currentAdmission.bedId) !== String(targetBed._id)) {
      await HospitalBed.updateOne(
        {
          _id: targetBed._id,

          hospitalId: hospital._id,

          status: "OCCUPIED",
        },

        {
          $set: { status: "AVAILABLE" },
        },
      );
    }

    throw error;
  }
}

// =====================================================

// DISCHARGE

// =====================================================

export async function dischargeIPDAdmission(
  ownerId: string,

  admissionId: string,

  input: DischargeIPDInput,
) {
  const hospital = await getOwnerHospital(ownerId);

  assertObjectId(admissionId, "admissionId");

  const admission = await IPDAdmission.findOne({
    _id: new Types.ObjectId(admissionId),

    hospitalId: hospital._id,

    status: "ADMITTED",
  });

  if (!admission) {
    throw new HttpError("Active IPD admission not found.", 404);
  }

  const updatedAdmission = await IPDAdmission.findOneAndUpdate(
    {
      _id: admission._id,

      hospitalId: hospital._id,

      status: "ADMITTED",
    },

    {
      $set: {
        status: "DISCHARGED",

        dischargeDate: input.dischargeDate || new Date(),

        dischargeType: input.dischargeType,

        dischargeSummary: input.dischargeSummary.trim(),

        dischargedBy: new Types.ObjectId(ownerId),
      },
    },

    { new: true },
  );

  if (!updatedAdmission) {
    throw new HttpError("This admission has already been discharged.", 409);
  }

  const released = await HospitalBed.updateOne(
    {
      _id: admission.bedId,

      hospitalId: hospital._id,

      status: "OCCUPIED",
    },

    {
      $set: { status: "AVAILABLE" },
    },
  );

  if (released.modifiedCount !== 1) {
    throw new HttpError(
      "Admission was discharged, but the bed status could not be updated. Please review the bed manually.",

      409,
    );
  }

  await notifyModuleEventSafely({
    hospitalId: String(hospital._id),
    module: "IPD_MANAGEMENT",
    event: "COMPLETE",
    recordId: String(updatedAdmission._id),
    recordNumber: updatedAdmission.admissionNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "IPD Admission Discharged",
    message: `IPD admission ${updatedAdmission.admissionNumber} was discharged.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/ipd/${updatedAdmission._id}`,
    assignedDoctorId: updatedAdmission.doctorId ? String(updatedAdmission.doctorId) : undefined,
    metadata: {
      patientId: String(updatedAdmission.patientId),
      admissionNumber: updatedAdmission.admissionNumber,
    },
  });

  return populateAdmission(updatedAdmission);
}

// =====================================================

// BED TRANSFER HISTORY

// =====================================================

export async function getIPDBedTransfers(ownerId: string, admissionId: string) {
  const hospital = await getOwnerHospital(ownerId);

  assertObjectId(admissionId, "admissionId");

  const admissionExists = await IPDAdmission.exists({
    _id: new Types.ObjectId(admissionId),

    hospitalId: hospital._id,
  });

  if (!admissionExists) {
    throw new HttpError("IPD admission not found.", 404);
  }

  return IPDBedTransfer.find({
    hospitalId: hospital._id,

    admissionId: new Types.ObjectId(admissionId),
  })

    .populate("fromWardId")

    .populate("fromRoomId")

    .populate("fromBedId")

    .populate("toWardId")

    .populate("toRoomId")

    .populate("toBedId")

    .populate("transferredBy")

    .sort({ transferDate: -1 });
}

// =====================================================

// DASHBOARD

// =====================================================

export async function getIPDDashboardSummary(ownerId: string) {
  const hospital = await getOwnerHospital(ownerId);

  const [totalAdmissions, activeAdmissions, dischargedAdmissions, availableBeds, occupiedBeds] =
    await Promise.all([
      IPDAdmission.countDocuments({
        hospitalId: hospital._id,
      }),

      IPDAdmission.countDocuments({
        hospitalId: hospital._id,

        status: "ADMITTED",
      }),

      IPDAdmission.countDocuments({
        hospitalId: hospital._id,

        status: "DISCHARGED",
      }),

      HospitalBed.countDocuments({
        hospitalId: hospital._id,

        status: "AVAILABLE",
      }),

      HospitalBed.countDocuments({
        hospitalId: hospital._id,

        status: "OCCUPIED",
      }),
    ]);

  return {
    totalAdmissions,

    activeAdmissions,

    dischargedAdmissions,

    availableBeds,

    occupiedBeds,
  };
}

export const getAdmittedPatients = async (ownerId: string) => {
  return await IPDAdmission.find({
    ownerId,
    status: "ADMITTED",
  })
    .populate("patientId")
    .populate("doctorId")
    .sort({ createdAt: -1 })
    .lean();
};
