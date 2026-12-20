import { Types } from "mongoose";

import {
  MedicationAdministration,
  NursingIntakeOutput,
  NursingNote,
  NursingObservation,
  NursingTask,
  NursingVital,
} from "./nursing.model";
import {
  CreateIntakeOutputInput,
  CreateMedicationAdministrationInput,
  CreateNursingNoteInput,
  CreateNursingTaskInput,
  CreateObservationInput,
  CreateVitalInput,
  DateRangeQuery,
  NursingActor,
  UpdateNursingTaskInput,
} from "./nursing.types";
import { RequestError } from "../hospital-emergency-ipd-request/emergency-ipd-request.service";
import { IPDAdmission } from "../hospital-ipd/ipd.models";
import Hospital from "../hospitals/hospital.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";

const badRequest = (message: string, status = 400): never => {
  throw new RequestError(message, status);
};

async function getActor(ownerId: string, userId: string): Promise<NursingActor> {
  if (!Types.ObjectId.isValid(ownerId) || !Types.ObjectId.isValid(userId)) {
    return badRequest("Invalid authenticated user.");
  }
  const hospital: any = await Hospital.findOne({ ownerId }).select("_id").lean();
  if (!hospital) return badRequest("Hospital not found for this account.", 404);
  return { ownerId, userId, hospitalId: hospital._id as Types.ObjectId };
}

async function assertAdmission(actor: NursingActor, patientId: string, admissionId: string) {
  if (!Types.ObjectId.isValid(patientId) || !Types.ObjectId.isValid(admissionId)) {
    return badRequest("Invalid patient or admission ID.");
  }
  const admission = await IPDAdmission.findOne({
    _id: admissionId,
    hospitalId: actor.hospitalId,
    patientId,
    status: "ADMITTED",
  })
    .select("_id patientId")
    .lean();
  if (!admission) return badRequest("Active IPD admission not found for this patient.", 404);
}

function pagination(query: DateRangeQuery) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

async function listWithPagination(model: any, filter: any, query: DateRangeQuery) {
  const { page, limit, skip } = pagination(query);

  const [items, total] = await Promise.all([
    model
      .find(filter)
      .populate("patientId", "firstName lastName fullName patientName name uhid phone")
      .populate("admissionId", "admissionNumber status")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    model.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function createVital(ownerId: string, userId: string, input: CreateVitalInput) {
  const actor = await getActor(ownerId, userId);
  await assertAdmission(actor, input.patientId, input.admissionId);
  const { patientId, admissionId, ...values } = input;
  return NursingVital.create({
    ...values,
    hospitalId: actor.hospitalId,
    patientId,
    admissionId,
    createdBy: userId,
  });
}

export async function listVitals(
  ownerId: string,
  userId: string,
  query: DateRangeQuery & {
    patientId?: string;
    admissionId?: string;
  },
) {
  const actor = await getActor(ownerId, userId);

  const filter: any = {
    hospitalId: actor.hospitalId,
  };

  if (query.patientId) {
    filter.patientId = query.patientId;
  }

  if (query.admissionId) {
    filter.admissionId = query.admissionId;
  }

  if (query.from || query.to) {
    const range: any = {};

    if (query.from && !Number.isNaN(Date.parse(query.from))) {
      range.$gte = new Date(query.from);
    }

    if (query.to && !Number.isNaN(Date.parse(query.to))) {
      range.$lte = new Date(query.to);
    }

    filter.recordedAt = range;
  }

  return NursingVital.find(filter)
    .populate("patientId", "firstName lastName uhid phone")
    .populate("admissionId", "admissionNumber status")
    .sort({ recordedAt: -1 })
    .lean();
}

export async function createNote(ownerId: string, userId: string, input: CreateNursingNoteInput) {
  const actor = await getActor(ownerId, userId);
  await assertAdmission(actor, input.patientId, input.admissionId);
  const { patientId, admissionId, ...values } = input;
  return NursingNote.create({
    ...values,
    hospitalId: actor.hospitalId,
    patientId,
    admissionId,
    createdBy: userId,
  });
}

export async function listNotes(
  ownerId: string,
  userId: string,
  query: DateRangeQuery & {
    patientId?: string;
    admissionId?: string;
  },
) {
  const actor = await getActor(ownerId, userId);

  const filter: any = {
    hospitalId: actor.hospitalId,
  };

  if (query.patientId) {
    filter.patientId = query.patientId;
  }

  if (query.admissionId) {
    filter.admissionId = query.admissionId;
  }

  if (query.from || query.to) {
    const range: any = {};

    if (query.from && !Number.isNaN(Date.parse(query.from))) {
      range.$gte = new Date(query.from);
    }

    if (query.to && !Number.isNaN(Date.parse(query.to))) {
      range.$lte = new Date(query.to);
    }

    filter.notedAt = range;
  }

  return listWithPagination(NursingNote, filter, query);
}

export async function createMedicationAdministration(
  ownerId: string,
  userId: string,
  input: CreateMedicationAdministrationInput,
) {
  const actor = await getActor(ownerId, userId);

  await assertAdmission(actor, input.patientId, input.admissionId);

  const { patientId, admissionId, ...values } = input;

  try {
    return await MedicationAdministration.create({
      ...values,

      hospitalId: actor.hospitalId,

      patientId,
      admissionId,

      // Created user
      createdBy: userId,

      // Administered user
      administeredBy: userId,
    });
  } catch (error: any) {
    if (error?.code === 11000) {
      // Log the exact index fields during development to identify duplicate conflicts.
      console.error("Medication administration duplicate key:", {
        keyPattern: error.keyPattern,
        keyValue: error.keyValue,
        message: error.message,
      });

      return badRequest(
        "This medicine already has an administration record for this prescription and scheduled time.",
        409,
      );
    }

    throw error;
  }
}

/**
 * Save multiple medication administration records in one API request.
 *
 * Each medicine is saved independently. If one medicine fails, the remaining
 * medicines are still processed and the response reports saved/failed rows.
 */
export type BulkMedicationAdministrationInput = {
  patientId: string;
  admissionId: string;
  medicines: Omit<CreateMedicationAdministrationInput, "patientId" | "admissionId">[];
};

export async function createBulkMedicationAdministration(
  ownerId: string,
  userId: string,
  input: BulkMedicationAdministrationInput,
) {
  if (!input || !Array.isArray(input.medicines) || input.medicines.length === 0) {
    return badRequest("At least one medicine is required.");
  }

  if (input.medicines.length > 100) {
    return badRequest("A maximum of 100 medicines can be saved per request.");
  }

  const actor = await getActor(ownerId, userId);

  // Validate the active IPD admission once for the whole batch.
  await assertAdmission(actor, input.patientId, input.admissionId);

  const savedRecords: any[] = [];
  const failedRecords: Array<{
    index: number;
    medicineId?: string;
    medicineName?: string;
    message: string;
    code?: number | string;
  }> = [];

  for (let index = 0; index < input.medicines.length; index += 1) {
    const medicine = input.medicines[index];

    try {
      if (!medicine || typeof medicine !== "object") {
        throw new Error("Invalid medicine record.");
      }

      if (!medicine.prescriptionId || !Types.ObjectId.isValid(String(medicine.prescriptionId))) {
        throw new Error("Invalid prescriptionId.");
      }

      if (!medicine.medicineId || !Types.ObjectId.isValid(String(medicine.medicineId))) {
        throw new Error("Invalid medicineId.");
      }

      if (!medicine.medicineName?.trim()) {
        throw new Error("medicineName is required.");
      }

      if (!medicine.dose?.trim()) {
        throw new Error("dose is required.");
      }

      if (!medicine.route?.trim()) {
        throw new Error("route is required.");
      }

      const scheduledAt = new Date(medicine.scheduledAt);
      if (!medicine.scheduledAt || Number.isNaN(scheduledAt.getTime())) {
        throw new Error("A valid scheduledAt date is required.");
      }

      // Do not accept hospitalId, patientId, admissionId, createdBy,
      // or administeredBy from the client. These are set by the server.
      const {
        hospitalId: _hospitalId,
        patientId: _patientId,
        admissionId: _admissionId,
        createdBy: _createdBy,
        administeredBy: _administeredBy,
        ...medicineValues
      } = medicine as any;

      const saved = await MedicationAdministration.create({
        ...medicineValues,
        scheduledAt,
        hospitalId: actor.hospitalId,
        patientId: input.patientId,
        admissionId: input.admissionId,
        createdBy: userId,
        administeredBy: userId,
      });

      savedRecords.push(saved);
    } catch (error: any) {
      const isDuplicate = error?.code === 11000;

      console.error("Bulk medication administration row failed:", {
        index,
        medicineId: medicine?.medicineId,
        medicineName: medicine?.medicineName,
        code: error?.code,
        keyPattern: error?.keyPattern,
        keyValue: error?.keyValue,
        message: error?.message,
      });

      failedRecords.push({
        index,
        medicineId: medicine?.medicineId ? String(medicine.medicineId) : undefined,
        medicineName: medicine?.medicineName,
        message: isDuplicate
          ? "This medicine already has an administration record for this prescription and scheduled time."
          : error?.message || "Unable to save this medicine.",
        code: isDuplicate ? 11000 : error?.statusCode,
      });
    }
  }

  return {
    total: input.medicines.length,
    savedCount: savedRecords.length,
    failedCount: failedRecords.length,
    savedRecords,
    failedRecords,
  };
}

export async function listMedicationAdministrations(
  ownerId: string,
  userId: string,
  query: DateRangeQuery & { patientId?: string; admissionId?: string; status?: string },
) {
  const actor = await getActor(ownerId, userId);
  const filter: any = { hospitalId: actor.hospitalId };
  if (query.patientId) filter.patientId = query.patientId;
  if (query.admissionId) filter.admissionId = query.admissionId;
  if (query.status) filter.status = query.status;
  if (query.from || query.to) {
    const range: any = {};
    if (query.from && !Number.isNaN(Date.parse(query.from))) range.$gte = new Date(query.from);
    if (query.to && !Number.isNaN(Date.parse(query.to))) range.$lte = new Date(query.to);
    filter.scheduledAt = range;
  }
  return listWithPagination(MedicationAdministration, filter, query);
}

export async function createIntakeOutput(
  ownerId: string,
  userId: string,
  input: CreateIntakeOutputInput,
) {
  const actor = await getActor(ownerId, userId);
  await assertAdmission(actor, input.patientId, input.admissionId);
  const { patientId, admissionId, ...values } = input;
  return NursingIntakeOutput.create({
    ...values,
    hospitalId: actor.hospitalId,
    patientId,
    admissionId,
    createdBy: userId,
  });
}

export async function listIntakeOutput(
  ownerId: string,
  userId: string,
  query: DateRangeQuery & { patientId?: string; admissionId?: string; entryType?: string },
) {
  const actor = await getActor(ownerId, userId);
  const filter: any = { hospitalId: actor.hospitalId };
  if (query.patientId) filter.patientId = query.patientId;
  if (query.admissionId) filter.admissionId = query.admissionId;
  if (query.entryType) filter.entryType = query.entryType;
  if (query.from || query.to) {
    const range: any = {};
    if (query.from && !Number.isNaN(Date.parse(query.from))) range.$gte = new Date(query.from);
    if (query.to && !Number.isNaN(Date.parse(query.to))) range.$lte = new Date(query.to);
    filter.recordedAt = range;
  }
  return listWithPagination(NursingIntakeOutput, filter, query);
}

export async function createTask(ownerId: string, userId: string, input: CreateNursingTaskInput) {
  const actor = await getActor(ownerId, userId);
  await assertAdmission(actor, input.patientId, input.admissionId);
  const { patientId, admissionId, ...values } = input;
  const task = await NursingTask.create({
    ...values,
    hospitalId: actor.hospitalId,
    patientId,
    admissionId,
    createdBy: userId,
  });
  await notifyModuleEventSafely({
    hospitalId: String(actor.hospitalId),
    module: "NURSING_STATION",
    event: "CREATE",
    recordId: String(task._id),
    senderId: userId,
    senderType: "HOSPITAL_USER",
    title: "Nursing Task Created",
    message: "A new nursing task was created.",
    priority: "MEDIUM",
    actionUrl: `/dashboard/hospital/nursing/${task._id}`,
    metadata: {
      patientId: String(task.patientId),
      admissionId: String(task.admissionId),
      assignedUserId: task.assignedTo ? String(task.assignedTo) : undefined,
    },
  });
  return task;
}

export async function listTasks(
  ownerId: string,
  userId: string,
  query: DateRangeQuery & {
    patientId?: string;
    admissionId?: string;
    status?: string;
    assignedTo?: string;
  },
) {
  const actor = await getActor(ownerId, userId);

  const filter: any = {
    hospitalId: actor.hospitalId,
  };

  if (query.patientId) {
    filter.patientId = query.patientId;
  }

  if (query.admissionId) {
    filter.admissionId = query.admissionId;
  }

  if (query.status) {
    filter.status = query.status;
  }

  if (query.assignedTo) {
    filter.assignedTo = query.assignedTo;
  }

  const { page, limit, skip } = pagination(query);

  const [items, total] = await Promise.all([
    NursingTask.find(filter)
      .populate("patientId", "firstName lastName fullName patientName uhid phone")
      .populate("admissionId", "admissionNumber status")
      .populate("createdBy", "name email")
      .populate("assignedTo", "name email")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    NursingTask.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function updateTask(
  ownerId: string,
  userId: string,
  taskId: string,
  input: UpdateNursingTaskInput,
) {
  const actor = await getActor(ownerId, userId);
  if (!Types.ObjectId.isValid(taskId)) return badRequest("Invalid task ID.");
  const update: Record<string, unknown> = { ...input };

  // Convert to string before comparing so this service also compiles
  // if UpdateNursingTaskInput.status was declared with an incomplete union.
  // The correct union must still include "COMPLETED" in nursing.types.ts.
  const status = input.status as string | undefined;

  if (status === "COMPLETED") {
    update.completedBy = userId;
    update.completedAt = new Date();
  } else if (status === "PENDING" || status === "IN_PROGRESS" || status === "CANCELLED") {
    update.completedBy = null;
    update.completedAt = null;
  }
  const task = await NursingTask.findOneAndUpdate(
    { _id: taskId, hospitalId: actor.hospitalId },
    { $set: update },
    { new: true, runValidators: true },
  );
  if (!task) return badRequest("Nursing task not found.", 404);

  await notifyModuleEventSafely({
    hospitalId: String(actor.hospitalId),
    module: "NURSING_STATION",
    event:
      status === "COMPLETED" ? "COMPLETE" : status === "CANCELLED" ? "CANCEL" : "STATUS_CHANGE",
    recordId: String(task._id),
    senderId: userId,
    senderType: "HOSPITAL_USER",
    title: status === "COMPLETED" ? "Nursing Task Completed" : "Nursing Task Updated",
    message:
      status === "COMPLETED"
        ? "A nursing task was completed."
        : `Nursing task status changed to ${String(task.status)}.`,
    priority: "MEDIUM",
    actionUrl: `/dashboard/hospital/nursing/${task._id}`,
    metadata: {
      patientId: String(task.patientId),
      admissionId: String(task.admissionId),
      status: task.status,
      assignedUserId: task.assignedTo ? String(task.assignedTo) : undefined,
    },
  });

  return task;
}

export async function createObservation(
  ownerId: string,
  userId: string,
  input: CreateObservationInput,
) {
  const actor = await getActor(ownerId, userId);

  await assertAdmission(actor, input.patientId, input.admissionId);

  const { patientId, admissionId, ...values } = input;

  return NursingObservation.create({
    ...values,
    hospitalId: actor.hospitalId,
    patientId,
    admissionId,

    // Authenticated user who created this observation
    createdBy: userId,
  });
}

export async function listObservations(
  ownerId: string,
  userId: string,
  query: DateRangeQuery & { patientId?: string; admissionId?: string; severity?: string },
) {
  const actor = await getActor(ownerId, userId);
  const filter: any = { hospitalId: actor.hospitalId };
  if (query.patientId) filter.patientId = query.patientId;
  if (query.admissionId) filter.admissionId = query.admissionId;
  if (query.severity) filter.severity = query.severity;
  if (query.from || query.to) {
    const range: any = {};
    if (query.from && !Number.isNaN(Date.parse(query.from))) range.$gte = new Date(query.from);
    if (query.to && !Number.isNaN(Date.parse(query.to))) range.$lte = new Date(query.to);
    filter.observedAt = range;
  }
  return listWithPagination(NursingObservation, filter, query);
}

export async function getNursingDashboard(ownerId: string, userId: string) {
  const actor = await getActor(ownerId, userId);
  const [
    activeAdmissions,
    pendingTasks,
    urgentTasks,
    todayVitals,
    criticalObservations,
    dueMedications,
  ] = await Promise.all([
    IPDAdmission.countDocuments({ hospitalId: actor.hospitalId, status: "ADMITTED" }),
    NursingTask.countDocuments({ hospitalId: actor.hospitalId, status: "PENDING" }),
    NursingTask.countDocuments({
      hospitalId: actor.hospitalId,
      status: { $in: ["PENDING", "IN_PROGRESS"] },
      priority: "URGENT",
    }),
    NursingVital.countDocuments({
      hospitalId: actor.hospitalId,
      recordedAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
    }),
    NursingObservation.countDocuments({ hospitalId: actor.hospitalId, severity: "CRITICAL" }),
    MedicationAdministration.countDocuments({
      hospitalId: actor.hospitalId,
      status: { $in: ["NOT_GIVEN", "HELD"] },
    }),
  ]);
  return {
    activeAdmissions,
    pendingTasks,
    urgentTasks,
    todayVitals,
    criticalObservations,
    dueMedications,
  };
}
