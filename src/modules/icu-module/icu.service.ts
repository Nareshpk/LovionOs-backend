import mongoose, { Types } from "mongoose";
import {
  ICUBed,
  ICUAdmission,
  ICUObservation,
  ICUVentilator,
  ICUVentilatorAssignment,
  ICUNursingRecord,
  ICUDoctorRound,
} from "./icu.model";
import {
  PaginationQuery,
  CreateBedInput,
  CreateAdmissionInput,
  CreateObservationInput,
  CreateVentilatorInput,
  AssignVentilatorInput,
  CreateNursingRecordInput,
  CreateDoctorRoundInput,
  DischargeInput,
} from "./icu.types";
import { notifyModuleEventSafely } from "../notifications/notification.service";
const Hospital = () => mongoose.model("Hospital");
const Patient = () => mongoose.model("HospitalPatient");
const oid = (id: string) => {
  if (!Types.ObjectId.isValid(id)) throw new Error("Invalid ID");
  return new Types.ObjectId(id);
};
export async function getICUActor(userId: string) {
  const hospital: any = await Hospital()
    .findOne({ ownerId: oid(userId) })
    .select("_id ownerId")
    .lean();
  if (!hospital) throw new Error("Hospital not found for this user");
  return { userId: oid(userId), ownerId: hospital.ownerId, hospitalId: hospital._id };
}
function pageArgs(q: PaginationQuery) {
  const page = Math.max(1, Number(q.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(q.limit) || 10));
  return { page, limit, skip: (page - 1) * limit };
}
async function list(model: any, filter: any, q: PaginationQuery, populate = false) {
  const { page, limit, skip } = pageArgs(q);
  let query = model.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit);
  if (populate)
    query = query
      .populate("patientId", "firstName lastName fullName patientName name uhid phone")
      .populate("bedId", "unitName bedNumber floor room status");
  const [items, total] = await Promise.all([query.lean(), model.countDocuments(filter)]);
  return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}
async function activeAdmission(hospitalId: any, id: string) {
  const item = await ICUAdmission.findOne({ _id: oid(id), hospitalId, status: "ACTIVE" });
  if (!item) throw new Error("Active ICU admission not found");
  return item;
}
export async function dashboard(a: any) {
  const h = a.hospitalId;
  const [
    total,
    available,
    occupied,
    maintenance,
    active,
    critical,
    ventilatorsAvailable,
    ventilatorsInUse,
    recentAdmissions,
  ] = await Promise.all([
    ICUBed.countDocuments({ hospitalId: h, isActive: true }),
    ICUBed.countDocuments({ hospitalId: h, isActive: true, status: "AVAILABLE" }),
    ICUBed.countDocuments({ hospitalId: h, isActive: true, status: "OCCUPIED" }),
    ICUBed.countDocuments({ hospitalId: h, isActive: true, status: "MAINTENANCE" }),
    ICUAdmission.countDocuments({ hospitalId: h, status: "ACTIVE" }),
    ICUAdmission.countDocuments({ hospitalId: h, status: "ACTIVE", acuity: "CRITICAL" }),
    ICUVentilator.countDocuments({ hospitalId: h, isActive: true, status: "AVAILABLE" }),
    ICUVentilator.countDocuments({ hospitalId: h, isActive: true, status: "IN_USE" }),
    ICUAdmission.find({ hospitalId: h, status: "ACTIVE" })
      .populate("patientId", "firstName lastName fullName patientName name uhid")
      .populate("bedId", "unitName bedNumber")
      .sort({ admittedAt: -1 })
      .limit(8)
      .lean(),
  ]);
  return {
    beds: { total, available, occupied, maintenance },
    admissions: { active, critical },
    ventilators: { available: ventilatorsAvailable, inUse: ventilatorsInUse },
    recentAdmissions,
  };
}
export async function createBed(a: any, input: CreateBedInput) {
  return ICUBed.create({ ...input, hospitalId: a.hospitalId, createdBy: a.userId });
}
export async function listBeds(a: any, q: any) {
  const f: any = { hospitalId: a.hospitalId, isActive: true };
  if (q.status) f.status = q.status;
  if (q.unitName) f.unitName = q.unitName;
  return list(ICUBed, f, q);
}
export async function updateBed(a: any, id: string, input: any) {
  const item = await ICUBed.findOneAndUpdate(
    { _id: oid(id), hospitalId: a.hospitalId, isActive: true },
    { $set: { ...input, updatedBy: a.userId } },
    { new: true, runValidators: true },
  );
  if (!item) throw new Error("ICU bed not found");
  return item;
}
export async function deactivateBed(a: any, id: string) {
  if (await ICUAdmission.exists({ hospitalId: a.hospitalId, bedId: oid(id), status: "ACTIVE" }))
    throw new Error("Cannot deactivate a bed with an active patient");
  const item = await ICUBed.findOneAndUpdate(
    { _id: oid(id), hospitalId: a.hospitalId },
    { $set: { isActive: false, updatedBy: a.userId } },
    { new: true },
  );
  if (!item) throw new Error("ICU bed not found");
  return item;
}
export async function markBedAvailable(a: any, id: string) {
  if (await ICUAdmission.exists({ hospitalId: a.hospitalId, bedId: oid(id), status: "ACTIVE" }))
    throw new Error("Bed is assigned to an active patient");
  const item = await ICUBed.findOneAndUpdate(
    { _id: oid(id), hospitalId: a.hospitalId, status: "CLEANING" },
    { $set: { status: "AVAILABLE", updatedBy: a.userId } },
    { new: true },
  );
  if (!item) throw new Error("Bed not found or not in CLEANING status");
  return item;
}
export async function createAdmission(a: any, input: CreateAdmissionInput) {
  const patient = await Patient()
    .findOne({ _id: oid(input.patientId), hospitalId: a.hospitalId })
    .select("_id")
    .lean();
  if (!patient) throw new Error("Patient not found in this hospital");
  const bed = await ICUBed.findOne({
    _id: oid(input.bedId),
    hospitalId: a.hospitalId,
    isActive: true,
    status: "AVAILABLE",
  });
  if (!bed) throw new Error("Selected ICU bed is not available");
  if (
    await ICUAdmission.exists({
      hospitalId: a.hospitalId,
      patientId: oid(input.patientId),
      status: "ACTIVE",
    })
  )
    throw new Error("Patient already has an active ICU admission");
  const admission = await ICUAdmission.create({
    ...input,
    hospitalId: a.hospitalId,
    createdBy: a.userId,
    patientId: oid(input.patientId),
    bedId: bed._id,
    ipdAdmissionId: input.ipdAdmissionId ? oid(input.ipdAdmissionId) : undefined,
    admittedAt: input.admittedAt ? new Date(input.admittedAt) : new Date(),
  });
  bed.status = "OCCUPIED";
  bed.updatedBy = a.userId;
  await bed.save();
  await notifyICUAdmissionEvent(
    a,
    admission,
    "CREATE",
    "New ICU Admission",
    `A patient was admitted to ICU bed ${bed.bedNumber}.`,
  );
  return admission;
}
export async function listAdmissions(a: any, q: any) {
  const f: any = { hospitalId: a.hospitalId };
  if (q.status) f.status = q.status;
  if (q.acuity) f.acuity = q.acuity;
  if (q.from || q.to) {
    f.admittedAt = {};
    if (q.from && !isNaN(Date.parse(q.from))) f.admittedAt.$gte = new Date(q.from);
    if (q.to && !isNaN(Date.parse(q.to))) f.admittedAt.$lte = new Date(q.to);
  }
  return list(ICUAdmission, f, q, true);
}
export async function getAdmission(a: any, id: string) {
  const item = await ICUAdmission.findOne({ _id: oid(id), hospitalId: a.hospitalId })
    .populate("patientId", "firstName lastName fullName patientName name uhid phone")
    .populate("bedId", "unitName bedNumber floor room status")
    .lean();
  if (!item) throw new Error("ICU admission not found");
  return item;
}
export async function updateAcuity(a: any, id: string, acuity: string) {
  const item = await ICUAdmission.findOneAndUpdate(
    { _id: oid(id), hospitalId: a.hospitalId, status: "ACTIVE" },
    { $set: { acuity, updatedBy: a.userId } },
    { new: true, runValidators: true },
  );
  if (!item) throw new Error("Active ICU admission not found");
  await notifyICUAdmissionEvent(
    a,
    item,
    "STATUS_CHANGE",
    "ICU Acuity Updated",
    `ICU acuity changed to ${acuity}.`,
  );
  return item;
}
export async function dischargeAdmission(a: any, id: string, input: DischargeInput) {
  const admission = await activeAdmission(a.hospitalId, id);
  admission.status = "DISCHARGED";
  admission.dischargedAt = input.dischargedAt ? new Date(input.dischargedAt) : new Date();
  admission.dischargeSummary = input.dischargeSummary;
  admission.dischargeDestination = input.destination;
  admission.dischargedBy = a.userId;
  admission.updatedBy = a.userId;
  await admission.save();
  await ICUBed.updateOne(
    { _id: admission.bedId, hospitalId: a.hospitalId },
    { $set: { status: "CLEANING", updatedBy: a.userId } },
  );
  const assignments = await ICUVentilatorAssignment.find({
    hospitalId: a.hospitalId,
    admissionId: admission._id,
    isActive: true,
  }).select("ventilatorId");
  await ICUVentilatorAssignment.updateMany(
    { hospitalId: a.hospitalId, admissionId: admission._id, isActive: true },
    { $set: { isActive: false, endedAt: new Date(), updatedBy: a.userId } },
  );
  if (assignments.length)
    await ICUVentilator.updateMany(
      { _id: { $in: assignments.map((x) => x.ventilatorId) }, hospitalId: a.hospitalId },
      { $set: { status: "AVAILABLE", updatedBy: a.userId } },
    );
  await notifyICUAdmissionEvent(
    a,
    admission,
    "COMPLETE",
    "ICU Admission Discharged",
    `Patient ${admission.patientId} has been discharged from ICU`,
  );
  return admission;
}
export async function createObservation(a: any, input: CreateObservationInput) {
  await activeAdmission(a.hospitalId, input.admissionId);
  return ICUObservation.create({
    ...input,
    hospitalId: a.hospitalId,
    createdBy: a.userId,
    admissionId: oid(input.admissionId),
    recordedAt: input.recordedAt ? new Date(input.recordedAt) : new Date(),
  });
}
export async function listObservations(a: any, id: string, q: PaginationQuery) {
  if (!(await ICUAdmission.exists({ _id: oid(id), hospitalId: a.hospitalId })))
    throw new Error("ICU admission not found");
  return list(ICUObservation, { hospitalId: a.hospitalId, admissionId: oid(id) }, q);
}
export async function createVentilator(a: any, input: CreateVentilatorInput) {
  return ICUVentilator.create({ ...input, hospitalId: a.hospitalId, createdBy: a.userId });
}
export async function listVentilators(a: any, q: any) {
  const f: any = { hospitalId: a.hospitalId, isActive: true };
  if (q.status) f.status = q.status;
  return list(ICUVentilator, f, q);
}
export async function assignVentilator(a: any, input: AssignVentilatorInput) {
  const admission = await activeAdmission(a.hospitalId, input.admissionId);
  const ventilator = await ICUVentilator.findOne({
    _id: oid(input.ventilatorId),
    hospitalId: a.hospitalId,
    isActive: true,
    status: "AVAILABLE",
  });
  if (!ventilator) throw new Error("Ventilator is not available");
  const result = await ICUVentilatorAssignment.create({
    ...input,
    hospitalId: a.hospitalId,
    createdBy: a.userId,
    admissionId: admission._id,
    ventilatorId: ventilator._id,
  });
  ventilator.status = "IN_USE";
  ventilator.updatedBy = a.userId;
  await ventilator.save();
  return result;
}
export async function releaseVentilator(a: any, id: string) {
  const item = await ICUVentilatorAssignment.findOneAndUpdate(
    { _id: oid(id), hospitalId: a.hospitalId, isActive: true },
    { $set: { isActive: false, endedAt: new Date(), updatedBy: a.userId } },
    { new: true },
  );
  if (!item) throw new Error("Active ventilator assignment not found");
  await ICUVentilator.updateOne(
    { _id: item.ventilatorId, hospitalId: a.hospitalId },
    { $set: { status: "AVAILABLE", updatedBy: a.userId } },
  );
  return item;
}
export async function listVentilatorAssignments(a: any, id: string) {
  return ICUVentilatorAssignment.find({ hospitalId: a.hospitalId, admissionId: oid(id) })
    .populate("ventilatorId", "ventilatorCode brand model status")
    .sort({ createdAt: -1 })
    .lean();
}
export async function createNursingRecord(a: any, input: CreateNursingRecordInput) {
  await activeAdmission(a.hospitalId, input.admissionId);
  return ICUNursingRecord.create({
    ...input,
    hospitalId: a.hospitalId,
    createdBy: a.userId,
    admissionId: oid(input.admissionId),
    recordedAt: input.recordedAt ? new Date(input.recordedAt) : new Date(),
  });
}
export async function listNursingRecords(a: any, id: string, q: PaginationQuery) {
  return list(ICUNursingRecord, { hospitalId: a.hospitalId, admissionId: oid(id) }, q);
}
export async function createDoctorRound(a: any, input: CreateDoctorRoundInput) {
  await activeAdmission(a.hospitalId, input.admissionId);
  return ICUDoctorRound.create({
    ...input,
    hospitalId: a.hospitalId,
    createdBy: a.userId,
    admissionId: oid(input.admissionId),
    roundedAt: input.roundedAt ? new Date(input.roundedAt) : new Date(),
  });
}
export async function listDoctorRounds(a: any, id: string, q: PaginationQuery) {
  return list(ICUDoctorRound, { hospitalId: a.hospitalId, admissionId: oid(id) }, q);
}
export async function notifyICUAdmissionEvent(
  a: any,
  admission: any,
  event: "CREATE" | "UPDATE" | "COMPLETE" | "STATUS_CHANGE",
  title: string,
  message: string,
) {
  await notifyModuleEventSafely({
    hospitalId: String(a.hospitalId),
    module: "ICU",
    event,
    recordId: String(admission._id),
    senderId: String(a.userId),
    senderType: "HOSPITAL_USER",
    title,
    message,
    priority: event === "COMPLETE" ? "HIGH" : "MEDIUM",
    actionUrl: `/dashboard/hospital/icu/${admission._id}`,
    metadata: {
      patientId: String(admission.patientId),
      bedId: admission.bedId ? String(admission.bedId) : undefined,
      status: admission.status,
    },
  });
}
