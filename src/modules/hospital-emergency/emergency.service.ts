import mongoose, { Types } from "mongoose";

import Hospital from "../hospitals/hospital.model";

import Patient from "../hospital-patients/patient.model";

import Doctor from "../hospital-doctors/doctor.model";

import Ward from "../hospital-wards/ward.model";

import Bed from "../hospital-beds/bed.model";

import Emergency from "./emergency.model";

import { notifyModuleEventSafely } from "../notifications/notification.service";

import type { EmergencyInput, EmergencyUpdateInput } from "./emergency.validation";

// =====================================================

// CUSTOM ERROR

// =====================================================

export class EmergencyError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);

    this.name = "EmergencyError";

    this.statusCode = statusCode;

    Object.setPrototypeOf(this, EmergencyError.prototype);
  }
}

// =====================================================

// COMMON HELPERS

// =====================================================

const isValidId = (id: unknown): id is string =>
  typeof id === "string" &&
  mongoose.Types.ObjectId.isValid(id) &&
  new mongoose.Types.ObjectId(id).toString() === id.toLowerCase();

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function getHospital(ownerId: string) {
  if (!isValidId(ownerId)) {
    throw new EmergencyError("Invalid hospital owner ID.", 400);
  }

  const hospital = await Hospital.findOne({ ownerId });

  if (!hospital) {
    throw new EmergencyError("Hospital not found.", 404);
  }

  return hospital;
}

async function getEmergency(hospitalId: Types.ObjectId, emergencyId: string) {
  if (!isValidId(emergencyId)) {
    throw new EmergencyError("Invalid emergency ID.", 400);
  }

  const emergency = await Emergency.findOne({
    _id: emergencyId,

    hospitalId,
  })

    .populate("patientId")

    .populate("doctorId")

    .populate("wardId")

    .populate("bedId");

  if (!emergency) {
    throw new EmergencyError("Emergency record not found.", 404);
  }

  return emergency;
}

function ensureActiveEmergency(status: string, ipdAdmissionId?: Types.ObjectId | null) {
  if (ipdAdmissionId || status === "ADMITTED") {
    throw new EmergencyError(
      "This patient has been transferred to IPD. Please manage the patient from the IPD module.",
      409,
    );
  }

  if (status === "DISCHARGED" || status === "REFERRED") {
    throw new EmergencyError("This emergency record can no longer be modified.", 409);
  }
}

function generateEmergencyNumber(): string {
  const date = new Date();

  const year = date.getFullYear();

  const month = String(date.getMonth() + 1).padStart(2, "0");

  const day = String(date.getDate()).padStart(2, "0");

  const unique = new mongoose.Types.ObjectId().toString().slice(-6).toUpperCase();

  return `EMR-${year}${month}${day}-${unique}`;
}

// =====================================================

// CREATE EMERGENCY

// =====================================================

export async function createEmergency(ownerId: string, input: EmergencyInput) {
  const hospital = await getHospital(ownerId);

  // Validate patient

  const patient = await Patient.findOne({
    _id: input.patientId,

    hospitalId: hospital._id,
  });

  if (!patient) {
    throw new EmergencyError("Patient not found in this hospital.", 404);
  }

  // Validate doctor (optional)

  if (input.doctorId) {
    const doctor = await Doctor.findOne({
      _id: input.doctorId,

      hospitalId: hospital._id,
    });

    if (!doctor) {
      throw new EmergencyError("Doctor not found in this hospital.", 404);
    }
  }

  const emergency = await Emergency.create({
    hospitalId: hospital._id,

    emergencyNumber: generateEmergencyNumber(),

    patientId: input.patientId,

    // Save doctor ID

    doctorId: input.doctorId || undefined,

    triageLevel: input.triageLevel || "MEDIUM",

    chiefComplaint: input.chiefComplaint,

    arrivalMode: input.arrivalMode,

    arrivalDate: input.arrivalDate ? new Date(input.arrivalDate) : new Date(),

    notes: input.notes,

    status: input.doctorId ? "UNDER_TREATMENT" : "WAITING",

    createdBy: ownerId,
  });

  // Notify emergency creation after database save.
  await notifyModuleEventSafely({
    hospitalId: String(hospital._id),
    module: "EMERGENCY",
    event: "CREATE",
    recordId: String(emergency._id),
    recordNumber: emergency.emergencyNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "New Emergency Case",
    message: `Emergency case ${emergency.emergencyNumber} was created.`,
    priority: emergency.triageLevel === "CRITICAL" ? "URGENT" : "HIGH",
    actionUrl: `/dashboard/hospital/emergency/${emergency._id}`,
    assignedDoctorId: emergency.doctorId ? String(emergency.doctorId) : undefined,
    metadata: { patientId: String(emergency.patientId), triageLevel: emergency.triageLevel },
  });

  return getEmergency(hospital._id, emergency._id.toString());
}

// =====================================================

// UPDATE EMERGENCY

// =====================================================

export async function updateEmergency(
  ownerId: string,

  emergencyId: string,

  input: EmergencyUpdateInput,
) {
  const hospital = await getHospital(ownerId);

  if (!isValidId(emergencyId)) {
    throw new EmergencyError("Invalid emergency ID.", 400);
  }

  const emergency = await Emergency.findOne({
    _id: emergencyId,

    hospitalId: hospital._id,
  });

  if (!emergency) {
    throw new EmergencyError("Emergency record not found.", 404);
  }

  ensureActiveEmergency(emergency.status, emergency.ipdAdmissionId);

  // ---------------------------------------------------

  // UPDATE PATIENT

  // ---------------------------------------------------

  if (input.patientId !== undefined) {
    const patient = await Patient.findOne({
      _id: input.patientId,

      hospitalId: hospital._id,
    });

    if (!patient) {
      throw new EmergencyError("Patient not found in this hospital.", 404);
    }

    emergency.patientId = new Types.ObjectId(input.patientId);
  }

  // ---------------------------------------------------

  // UPDATE DOCTOR

  // ---------------------------------------------------

  if (input.doctorId !== undefined) {
    // Remove doctor assignment

    if (input.doctorId === null || input.doctorId === "") {
      emergency.set("doctorId", undefined);

      // Do not change status if a bed is already allocated.

      if (emergency.status === "UNDER_TREATMENT" && !emergency.bedId) {
        emergency.status = "WAITING";
      }
    } else {
      // Verify doctor belongs to the same hospital

      const doctor = await Doctor.findOne({
        _id: input.doctorId,

        hospitalId: hospital._id,
      });

      if (!doctor) {
        throw new EmergencyError("Doctor not found in this hospital.", 404);
      }

      emergency.doctorId = new Types.ObjectId(input.doctorId);

      if (emergency.status === "WAITING") {
        emergency.status = "UNDER_TREATMENT";
      }
    }
  }

  // ---------------------------------------------------

  // UPDATE TRIAGE

  // ---------------------------------------------------

  if (input.triageLevel !== undefined) {
    emergency.triageLevel = input.triageLevel;
  }

  // ---------------------------------------------------

  // UPDATE CHIEF COMPLAINT

  // ---------------------------------------------------

  if (input.chiefComplaint !== undefined) {
    emergency.chiefComplaint = input.chiefComplaint;
  }

  // ---------------------------------------------------

  // UPDATE ARRIVAL MODE

  // ---------------------------------------------------

  if (input.arrivalMode !== undefined) {
    emergency.arrivalMode = input.arrivalMode;
  }

  // ---------------------------------------------------

  // UPDATE ARRIVAL DATE

  // ---------------------------------------------------

  if (input.arrivalDate !== undefined) {
    emergency.arrivalDate = new Date(input.arrivalDate);
  }

  // ---------------------------------------------------

  // UPDATE NOTES

  // ---------------------------------------------------

  if (input.notes !== undefined) {
    emergency.notes = input.notes;
  }

  await emergency.save();

  // Notify emergency update after database save.
  await notifyModuleEventSafely({
    hospitalId: String(hospital._id),
    module: "EMERGENCY",
    event: "UPDATE",
    recordId: String(emergency._id),
    recordNumber: emergency.emergencyNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Emergency Case Updated",
    message: `Emergency case ${emergency.emergencyNumber} was updated.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/emergency/${emergency._id}`,
    assignedDoctorId: emergency.doctorId ? String(emergency.doctorId) : undefined,
    metadata: { patientId: String(emergency.patientId), status: emergency.status },
  });

  return getEmergency(hospital._id, emergencyId);
}

// =====================================================

// LIST EMERGENCIES

// =====================================================

export async function getEmergencies(
  ownerId: string,

  options: {
    page?: number;

    limit?: number;

    search?: string;

    status?: string;

    triageLevel?: string;
  } = {},
) {
  const hospital = await getHospital(ownerId);

  const page = Math.max(1, Number(options.page) || 1);

  const limit = Math.min(100, Math.max(1, Number(options.limit) || 10));

  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {
    hospitalId: hospital._id,
  };

  if (options.status) {
    filter.status = options.status;
  }

  if (options.triageLevel) {
    filter.triageLevel = options.triageLevel;
  }

  if (options.search?.trim()) {
    const search = escapeRegex(options.search.trim());

    filter.$or = [
      {
        emergencyNumber: {
          $regex: search,

          $options: "i",
        },
      },

      {
        chiefComplaint: {
          $regex: search,

          $options: "i",
        },
      },
    ];
  }

  const [records, total] = await Promise.all([
    Emergency.find(filter)

      .populate("patientId")

      .populate("doctorId")

      .populate("wardId")

      .populate("bedId")

      .sort({ createdAt: -1 })

      .skip(skip)

      .limit(limit)

      .lean(),

    Emergency.countDocuments(filter),
  ]);

  return {
    emergencies: records,

    pagination: {
      total,

      page,

      limit,

      totalPages: Math.ceil(total / limit),
    },
  };
}

// =====================================================

// GET SINGLE EMERGENCY

// =====================================================

export async function getEmergencyById(ownerId: string, emergencyId: string) {
  const hospital = await getHospital(ownerId);

  return getEmergency(hospital._id, emergencyId);
}

// =====================================================

// UPDATE TRIAGE

// =====================================================

export async function updateTriage(ownerId: string, emergencyId: string, triageLevel: string) {
  const hospital = await getHospital(ownerId);

  if (!isValidId(emergencyId)) {
    throw new EmergencyError("Invalid emergency ID.", 400);
  }

  const emergency = await Emergency.findOneAndUpdate(
    {
      _id: emergencyId,

      hospitalId: hospital._id,

      ipdAdmissionId: null,

      status: {
        $nin: ["DISCHARGED", "REFERRED", "ADMITTED"],
      },
    },

    {
      $set: { triageLevel },
    },

    {
      new: true,

      runValidators: true,
    },
  );

  if (!emergency) {
    throw new EmergencyError("Emergency record not found or cannot be updated.", 404);
  }

  return getEmergency(hospital._id, emergencyId);
}

// =====================================================

// ASSIGN DOCTOR

// =====================================================

export async function assignDoctor(ownerId: string, emergencyId: string, doctorId: string) {
  const hospital = await getHospital(ownerId);

  if (!isValidId(emergencyId) || !isValidId(doctorId)) {
    throw new EmergencyError("Invalid emergency ID or doctor ID.", 400);
  }

  const doctor = await Doctor.findOne({
    _id: doctorId,

    hospitalId: hospital._id,
  });

  if (!doctor) {
    throw new EmergencyError("Doctor not found in this hospital.", 404);
  }

  const emergency = await Emergency.findOneAndUpdate(
    {
      _id: emergencyId,

      hospitalId: hospital._id,

      ipdAdmissionId: null,

      status: {
        $nin: ["DISCHARGED", "REFERRED", "ADMITTED"],
      },
    },

    {
      $set: {
        doctorId,

        status: "UNDER_TREATMENT",
      },
    },

    {
      new: true,

      runValidators: true,
    },
  );

  if (!emergency) {
    throw new EmergencyError("Emergency record not found or cannot be updated.", 404);
  }

  // Notify doctor assignment after database save.
  await notifyModuleEventSafely({
    hospitalId: String(hospital._id),
    module: "EMERGENCY",
    event: "ASSIGN",
    recordId: String(emergency._id),
    recordNumber: emergency.emergencyNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Emergency Doctor Assigned",
    message: `A doctor was assigned to emergency case ${emergency.emergencyNumber}.`,
    priority: "URGENT",
    actionUrl: `/dashboard/hospital/emergency/${emergency._id}`,
    assignedDoctorId: String(emergency.doctorId),
    metadata: { patientId: String(emergency.patientId), doctorId: String(emergency.doctorId) },
  });

  return getEmergency(hospital._id, emergencyId);
}

// =====================================================

// ADD VITALS

// =====================================================

export async function addVitals(
  ownerId: string,

  emergencyId: string,

  vitals: Record<string, unknown>,
) {
  const hospital = await getHospital(ownerId);

  if (!isValidId(emergencyId)) {
    throw new EmergencyError("Invalid emergency ID.", 400);
  }

  const emergency = await Emergency.findOneAndUpdate(
    {
      _id: emergencyId,

      hospitalId: hospital._id,

      ipdAdmissionId: null,

      status: {
        $nin: ["DISCHARGED", "REFERRED", "ADMITTED"],
      },
    },

    {
      $push: {
        vitals: {
          ...vitals,

          recordedAt: new Date(),

          recordedBy: ownerId,
        },
      },
    },

    {
      new: true,

      runValidators: true,
    },
  );

  if (!emergency) {
    throw new EmergencyError("Emergency record not found or cannot be updated.", 404);
  }

  return getEmergency(hospital._id, emergencyId);
}

// =====================================================

// ADD TREATMENT

// =====================================================

export async function addTreatment(
  ownerId: string,

  emergencyId: string,

  treatment: {
    treatment: string;

    notes?: string;
  },
) {
  const hospital = await getHospital(ownerId);

  if (!isValidId(emergencyId)) {
    throw new EmergencyError("Invalid emergency ID.", 400);
  }

  const emergency = await Emergency.findOneAndUpdate(
    {
      _id: emergencyId,

      hospitalId: hospital._id,

      ipdAdmissionId: null,

      status: {
        $nin: ["DISCHARGED", "REFERRED", "ADMITTED"],
      },
    },

    {
      $push: {
        treatments: {
          ...treatment,

          treatedAt: new Date(),

          treatedBy: ownerId,
        },
      },

      $set: {
        status: "UNDER_TREATMENT",
      },
    },

    {
      new: true,

      runValidators: true,
    },
  );

  if (!emergency) {
    throw new EmergencyError("Emergency record not found or cannot be updated.", 404);
  }

  return getEmergency(hospital._id, emergencyId);
}

// =====================================================

// ALLOCATE EMERGENCY BED

// =====================================================

export async function allocateBed(
  ownerId: string,

  emergencyId: string,

  wardId: string,

  bedId: string,
) {
  const hospital = await getHospital(ownerId);

  if (!isValidId(emergencyId) || !isValidId(wardId) || !isValidId(bedId)) {
    throw new EmergencyError("Invalid emergency, ward or bed ID.", 400);
  }

  const emergency = await Emergency.findOne({
    _id: emergencyId,

    hospitalId: hospital._id,

    ipdAdmissionId: null,

    status: {
      $nin: ["DISCHARGED", "REFERRED", "ADMITTED"],
    },
  });

  if (!emergency) {
    throw new EmergencyError("Emergency record not found.", 404);
  }

  if (emergency.bedId) {
    throw new EmergencyError("A bed is already allocated. Release or transfer it first.", 409);
  }

  // Validate active ward

  const ward = await Ward.findOne({
    _id: wardId,

    hospitalId: hospital._id,

    status: "ACTIVE",
  });

  if (!ward) {
    throw new EmergencyError("Active ward not found.", 404);
  }

  // Atomically claim available bed

  const bed = await Bed.findOneAndUpdate(
    {
      _id: bedId,

      hospitalId: hospital._id,

      wardId,

      status: "AVAILABLE",
    },

    {
      $set: {
        status: "OCCUPIED",
      },
    },

    {
      new: true,

      runValidators: true,
    },
  );

  if (!bed) {
    throw new EmergencyError("Bed is unavailable or does not belong to the selected ward.", 409);
  }

  // Attach bed to emergency

  try {
    const updated = await Emergency.findOneAndUpdate(
      {
        _id: emergencyId,

        hospitalId: hospital._id,

        $or: [{ bedId: { $exists: false } }, { bedId: null }],

        status: {
          $nin: ["DISCHARGED", "REFERRED", "ADMITTED"],
        },
      },

      {
        $set: {
          wardId,

          bedId,

          status: "UNDER_TREATMENT",
        },
      },

      {
        new: true,

        runValidators: true,
      },
    );

    if (!updated) {
      throw new EmergencyError("Unable to attach bed to emergency record.", 409);
    }
  } catch (error) {
    // Release the bed if emergency update fails

    await Bed.updateOne(
      {
        _id: bedId,

        hospitalId: hospital._id,

        status: "OCCUPIED",
      },

      {
        $set: {
          status: "AVAILABLE",
        },
      },
    );

    throw error;
  }

  return getEmergency(hospital._id, emergencyId);
}

// =====================================================

// DISCHARGE EMERGENCY PATIENT

// =====================================================

export async function dischargeEmergency(
  ownerId: string,

  emergencyId: string,

  dischargeSummary: string,
) {
  const hospital = await getHospital(ownerId);

  if (!isValidId(emergencyId)) {
    throw new EmergencyError("Invalid emergency ID.", 400);
  }

  const emergency = await Emergency.findOne({
    _id: emergencyId,

    hospitalId: hospital._id,
  });

  if (!emergency) {
    throw new EmergencyError("Emergency record not found.", 404);
  }

  if (emergency.ipdAdmissionId || emergency.status === "ADMITTED") {
    throw new EmergencyError(
      "This patient has been transferred to IPD. Please discharge the patient from the IPD module.",
      409,
    );
  }

  if (emergency.status === "DISCHARGED") {
    throw new EmergencyError("Patient is already discharged.", 409);
  }

  if (emergency.status === "REFERRED") {
    throw new EmergencyError("Referred emergency records cannot be discharged.", 409);
  }

  // Release allocated bed

  if (emergency.bedId) {
    const released = await Bed.findOneAndUpdate(
      {
        _id: emergency.bedId,

        hospitalId: hospital._id,

        status: "OCCUPIED",
      },

      {
        $set: {
          status: "AVAILABLE",
        },
      },

      {
        new: true,
      },
    );

    if (!released) {
      throw new EmergencyError("Bed could not be released. Please verify bed status.", 409);
    }
  }

  // Update emergency record

  const updated = await Emergency.findOneAndUpdate(
    {
      _id: emergencyId,

      hospitalId: hospital._id,

      ipdAdmissionId: null,

      status: {
        $nin: ["DISCHARGED", "REFERRED", "ADMITTED"],
      },
    },

    {
      $set: {
        status: "DISCHARGED",

        dischargeDate: new Date(),

        dischargeSummary,
      },

      $unset: {
        bedId: 1,

        wardId: 1,
      },
    },

    {
      new: true,

      runValidators: true,
    },
  );

  if (!updated) {
    throw new EmergencyError("Unable to discharge emergency record.", 409);
  }

  // Notify emergency discharge after database save.
  await notifyModuleEventSafely({
    hospitalId: String(hospital._id),
    module: "EMERGENCY",
    event: "COMPLETE",
    recordId: String(updated._id),
    recordNumber: updated.emergencyNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Emergency Patient Discharged",
    message: `Emergency case ${updated.emergencyNumber} was discharged.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/emergency/${updated._id}`,
    assignedDoctorId: updated.doctorId ? String(updated.doctorId) : undefined,
    metadata: { patientId: String(updated.patientId), status: updated.status },
  });

  return getEmergency(hospital._id, emergencyId);
}

// =====================================================

// DASHBOARD SUMMARY

// =====================================================

export async function getEmergencyDashboard(ownerId: string) {
  const hospital = await getHospital(ownerId);

  const [total, waiting, underTreatment, critical, discharged, recent] = await Promise.all([
    // Total emergencies

    Emergency.countDocuments({
      hospitalId: hospital._id,
    }),

    // Waiting

    Emergency.countDocuments({
      hospitalId: hospital._id,

      status: "WAITING",
    }),

    // Under treatment

    Emergency.countDocuments({
      hospitalId: hospital._id,

      status: "UNDER_TREATMENT",
    }),

    // Critical active cases

    Emergency.countDocuments({
      hospitalId: hospital._id,

      triageLevel: "CRITICAL",

      status: {
        $nin: ["DISCHARGED", "REFERRED", "ADMITTED"],
      },
    }),

    // Discharged

    Emergency.countDocuments({
      hospitalId: hospital._id,

      status: "DISCHARGED",
    }),

    // Recent emergencies

    Emergency.find({
      hospitalId: hospital._id,
    })

      .populate("patientId")

      .populate("doctorId")

      .sort({ createdAt: -1 })

      .limit(10)

      .lean(),
  ]);

  return {
    summary: {
      total,

      waiting,

      underTreatment,

      critical,

      discharged,
    },

    recent,
  };
}
