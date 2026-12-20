import { Types } from "mongoose";
import Hospital from "../hospitals/hospital.model";
import Patient from "../hospital-patients/patient.model";
import { InsuranceProvider, PatientInsurancePolicy, InsuranceClaim } from "./insurance.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";

type Actor = { ownerId: string };

const toObjectId = (value: string) => new Types.ObjectId(value);

async function getHospitalId(ownerId: string) {
  if (!Types.ObjectId.isValid(ownerId)) throw new Error("Invalid authenticated user");
  const hospital = await Hospital.findOne({
    ownerId: toObjectId(ownerId),
  }).select("_id");
  if (!hospital) throw new Error("Hospital not found for this user");
  return hospital._id;
}

async function assertPatientInHospital(patientId: string, hospitalId: Types.ObjectId) {
  if (!Types.ObjectId.isValid(patientId)) throw new Error("Invalid patientId");
  const patient = await Patient.findOne({
    _id: toObjectId(patientId),
    hospitalId,
  }).select("_id");
  if (!patient) throw new Error("Patient not found in this hospital");
}

function cleanUpdate<T extends Record<string, unknown>>(input: T, allowed: string[]) {
  const output: Record<string, unknown> = {};
  for (const key of allowed) {
    if (input[key] !== undefined) output[key] = input[key];
  }
  return output;
}

export async function listProviders(actor: Actor, query: Record<string, unknown>) {
  const hospitalId = await getHospitalId(actor.ownerId);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
  const filter: Record<string, unknown> = { hospitalId };
  if (query.status && ["active", "inactive"].includes(String(query.status))) {
    filter.status = query.status;
  }
  if (query.search) {
    filter.$or = [
      { name: { $regex: String(query.search), $options: "i" } },
      { code: { $regex: String(query.search), $options: "i" } },
    ];
  }
  const [data, total] = await Promise.all([
    InsuranceProvider.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    InsuranceProvider.countDocuments(filter),
  ]);
  return { data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

export async function createProvider(actor: Actor, input: Record<string, unknown>) {
  const hospitalId = await getHospitalId(actor.ownerId);
  const provider = await InsuranceProvider.create({
    ...cleanUpdate(input, [
      "name",
      "code",
      "contactPerson",
      "email",
      "phone",
      "address",
      "website",
      "notes",
      "status",
    ]),
    hospitalId,
    createdBy: toObjectId(actor.ownerId),
    updatedBy: toObjectId(actor.ownerId),
  });
  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "INSURANCE_TPA",
    event: "CREATE",
    recordId: String(provider._id),
    senderId: String(actor.ownerId),
    senderType: "HOSPITAL_USER",
    title: "Insurance Provider Created",
    message: `Insurance provider ${provider.name} was created.`,
    priority: "MEDIUM",
    actionUrl: "/dashboard/hospital/insurance",
  });
  return provider;
}

export async function getProvider(actor: Actor, id: string) {
  const hospitalId = await getHospitalId(actor.ownerId);
  const provider = await InsuranceProvider.findOne({ _id: id, hospitalId });
  if (!provider) throw new Error("Insurance provider not found");
  return provider;
}

export async function updateProvider(actor: Actor, id: string, input: Record<string, unknown>) {
  const hospitalId = await getHospitalId(actor.ownerId);
  const update = cleanUpdate(input, [
    "name",
    "code",
    "contactPerson",
    "email",
    "phone",
    "address",
    "website",
    "notes",
    "status",
  ]);
  update.updatedBy = toObjectId(actor.ownerId);
  const provider = await InsuranceProvider.findOneAndUpdate(
    { _id: id, hospitalId },
    { $set: update },
    { new: true, runValidators: true },
  );
  if (!provider) throw new Error("Insurance provider not found");
  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "INSURANCE_TPA",
    event: "UPDATE",
    recordId: String(provider._id),
    senderId: String(actor.ownerId),
    senderType: "HOSPITAL_USER",
    title: "Insurance Provider Updated",
    message: `Insurance provider ${provider.name} was updated.`,
    priority: "MEDIUM",
    actionUrl: "/dashboard/hospital/insurance",
  });
  return provider;
}

export async function deleteProvider(actor: Actor, id: string) {
  const hospitalId = await getHospitalId(actor.ownerId);
  const [policyCount, claimCount] = await Promise.all([
    PatientInsurancePolicy.countDocuments({ hospitalId, providerId: id }),
    InsuranceClaim.countDocuments({ hospitalId, providerId: id }),
  ]);
  if (policyCount || claimCount)
    throw new Error("Provider is linked to policies or claims; deactivate it instead");
  const result = await InsuranceProvider.findOneAndDelete({ _id: id, hospitalId });
  if (!result) throw new Error("Insurance provider not found");
  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "INSURANCE_TPA",
    event: "DELETE",
    recordId: id,
    senderId: String(actor.ownerId),
    senderType: "HOSPITAL_USER",
    title: "Insurance Provider Deleted",
    message: "An insurance provider was deleted.",
    priority: "MEDIUM",
    actionUrl: "/dashboard/hospital/insurance",
  });
  return { id };
}

export async function listPolicies(actor: Actor, query: Record<string, unknown>) {
  const hospitalId = await getHospitalId(actor.ownerId);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
  const filter: Record<string, unknown> = { hospitalId };
  if (query.patientId) filter.patientId = query.patientId;
  if (query.providerId) filter.providerId = query.providerId;
  if (query.status) filter.status = query.status;
  const [data, total] = await Promise.all([
    PatientInsurancePolicy.find(filter)
      .populate({
        path: "patientId",
        model: Patient,
        select: "firstName lastName name uhid",
      })
      .populate("providerId", "name code")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    PatientInsurancePolicy.countDocuments(filter),
  ]);
  return { data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

export async function createPolicy(actor: Actor, input: Record<string, unknown>) {
  const hospitalId = await getHospitalId(actor.ownerId);
  await assertPatientInHospital(String(input.patientId), hospitalId);
  const provider = await InsuranceProvider.findOne({
    _id: input.providerId,
    hospitalId,
    status: "active",
  }).select("_id");
  if (!provider) throw new Error("Active insurance provider not found");
  const policy = await PatientInsurancePolicy.create({
    ...cleanUpdate(input, [
      "patientId",
      "providerId",
      "policyNumber",
      "memberId",
      "groupNumber",
      "planName",
      "policyHolderName",
      "relationshipToPatient",
      "coverageAmount",
      "deductibleAmount",
      "copayAmount",
      "validFrom",
      "validTo",
      "status",
      "documents",
      "notes",
    ]),
    hospitalId,
    createdBy: toObjectId(actor.ownerId),
    updatedBy: toObjectId(actor.ownerId),
  });
  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "INSURANCE_TPA",
    event: "CREATE",
    recordId: String(policy._id),
    senderId: String(actor.ownerId),
    senderType: "HOSPITAL_USER",
    title: "Insurance Policy Created",
    message: "An insurance policy was created.",
    priority: "MEDIUM",
    actionUrl: "/dashboard/hospital/insurance",
  });
  return policy;
}

export async function getPolicy(actor: Actor, id: string) {
  const hospitalId = await getHospitalId(actor.ownerId);
  const policy = await PatientInsurancePolicy.findOne({ _id: id, hospitalId })
    .populate({
      path: "patientId",
      model: Patient,
      select: "firstName lastName name uhid",
    })
    .populate("providerId", "name code");
  if (!policy) throw new Error("Insurance policy not found");
  return policy;
}

export async function updatePolicy(actor: Actor, id: string, input: Record<string, unknown>) {
  const hospitalId = await getHospitalId(actor.ownerId);
  if (input.patientId) await assertPatientInHospital(String(input.patientId), hospitalId);
  if (input.providerId) {
    const provider = await InsuranceProvider.findOne({ _id: input.providerId, hospitalId }).select(
      "_id",
    );
    if (!provider) throw new Error("Insurance provider not found");
  }
  const update = cleanUpdate(input, [
    "patientId",
    "providerId",
    "policyNumber",
    "memberId",
    "groupNumber",
    "planName",
    "policyHolderName",
    "relationshipToPatient",
    "coverageAmount",
    "deductibleAmount",
    "copayAmount",
    "validFrom",
    "validTo",
    "status",
    "documents",
    "notes",
  ]);
  update.updatedBy = toObjectId(actor.ownerId);
  const policy = await PatientInsurancePolicy.findOneAndUpdate(
    { _id: id, hospitalId },
    { $set: update },
    { new: true, runValidators: true },
  );
  if (!policy) throw new Error("Insurance policy not found");
  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "INSURANCE_TPA",
    event: "UPDATE",
    recordId: String(policy._id),
    senderId: String(actor.ownerId),
    senderType: "HOSPITAL_USER",
    title: "Insurance Policy Updated",
    message: "An insurance policy was updated.",
    priority: "MEDIUM",
    actionUrl: "/dashboard/hospital/insurance",
  });
  return policy;
}

export async function deletePolicy(actor: Actor, id: string) {
  const hospitalId = await getHospitalId(actor.ownerId);
  const claimCount = await InsuranceClaim.countDocuments({ hospitalId, policyId: id });
  if (claimCount) throw new Error("Policy has claims; cancel it instead of deleting");
  const policy = await PatientInsurancePolicy.findOneAndDelete({ _id: id, hospitalId });
  if (!policy) throw new Error("Insurance policy not found");
  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "INSURANCE_TPA",
    event: "DELETE",
    recordId: id,
    senderId: String(actor.ownerId),
    senderType: "HOSPITAL_USER",
    title: "Insurance Policy Deleted",
    message: "An insurance policy was deleted.",
    priority: "MEDIUM",
    actionUrl: "/dashboard/hospital/insurance",
  });
  return { id };
}

async function makeClaimNumber() {
  const date = new Date();
  const day = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
  return `IC-${day}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export async function listClaims(actor: Actor, query: Record<string, unknown>) {
  const hospitalId = await getHospitalId(actor.ownerId);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
  const filter: Record<string, unknown> = { hospitalId };
  if (query.status) filter.status = query.status;
  if (query.patientId) filter.patientId = query.patientId;
  if (query.providerId) filter.providerId = query.providerId;
  if (query.search) {
    filter.$or = [
      { claimNumber: { $regex: String(query.search), $options: "i" } },
      { invoiceNumber: { $regex: String(query.search), $options: "i" } },
    ];
  }
  const [data, total] = await Promise.all([
    InsuranceClaim.find(filter)
      .populate({
        path: "patientId",
        model: Patient,
        select: "firstName lastName name uhid",
      })
      .populate("providerId", "name code")
      .populate("policyId", "policyNumber planName")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    InsuranceClaim.countDocuments(filter),
  ]);
  return { data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

export async function createClaim(actor: Actor, input: Record<string, unknown>) {
  const hospitalId = await getHospitalId(actor.ownerId);

  const patientId = String(input.patientId || "");
  const policyId = String(input.policyId || "");
  const requestedProviderId = input.providerId ? String(input.providerId) : "";

  if (!patientId) {
    throw new Error("Patient ID is required");
  }

  if (!policyId || !Types.ObjectId.isValid(policyId)) {
    throw new Error("Valid insurance policy ID is required");
  }

  await assertPatientInHospital(patientId, hospitalId);

  // Find the policy using its ID, hospital and patient.
  // Provider ID is taken from the policy itself.
  const policy = await PatientInsurancePolicy.findOne({
    _id: new Types.ObjectId(policyId),
    hospitalId,
    patientId: new Types.ObjectId(patientId),
    status: "active",
  });

  if (!policy) {
    throw new Error(
      "No active insurance policy found for this patient. Please check the selected policy.",
    );
  }

  // Validate policy dates.
  const now = new Date();
  const validFrom = new Date(policy.validFrom);
  const validTo = new Date(policy.validTo);

  if (
    Number.isNaN(validFrom.getTime()) ||
    Number.isNaN(validTo.getTime()) ||
    validFrom > now ||
    validTo < now
  ) {
    throw new Error(
      "The selected insurance policy is not currently valid. Please check its validity dates.",
    );
  }

  // Get provider directly from the selected policy.
  const providerId = String(policy.providerId);

  if (requestedProviderId && requestedProviderId !== providerId) {
    throw new Error("Selected insurance provider does not match the policy provider.");
  }

  const provider = await InsuranceProvider.findOne({
    _id: policy.providerId,
    hospitalId,
    status: "active",
  }).select("_id");

  if (!provider) {
    throw new Error("Active insurance provider not found");
  }

  const claimedAmount = Number(input.claimedAmount);

  if (!Number.isFinite(claimedAmount) || claimedAmount <= 0) {
    throw new Error("Please enter a valid claimed amount");
  }

  if (claimedAmount > policy.coverageAmount) {
    throw new Error("Claimed amount cannot exceed policy coverage amount");
  }

  const claim = await InsuranceClaim.create({
    ...cleanUpdate(input, [
      "invoiceId",
      "invoiceNumber",
      "claimType",
      "diagnosis",
      "treatmentDetails",
      "documents",
      "notes",
    ]),

    hospitalId,
    patientId: new Types.ObjectId(patientId),
    policyId: policy._id,
    providerId: policy.providerId,

    claimedAmount,
    claimNumber: await makeClaimNumber(),

    createdBy: toObjectId(actor.ownerId),
    updatedBy: toObjectId(actor.ownerId),
  });
  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "INSURANCE_TPA",
    event: "CREATE",
    recordId: String(claim._id),
    senderId: String(actor.ownerId),
    senderType: "HOSPITAL_USER",
    title: "Insurance Claim Created",
    message: "A new insurance claim was submitted.",
    priority: "HIGH",
    actionUrl: "/dashboard/hospital/insurance",
  });
  return claim;
}

export async function getClaim(actor: Actor, id: string) {
  const hospitalId = await getHospitalId(actor.ownerId);
  const claim = await InsuranceClaim.findOne({ _id: id, hospitalId })
    .populate({
      path: "patientId",
      model: Patient,
      select: "firstName lastName name uhid",
    })
    .populate("providerId", "name code")
    .populate("policyId", "policyNumber planName coverageAmount");
  if (!claim) throw new Error("Insurance claim not found");
  return claim;
}

export async function updateClaimStatus(actor: Actor, id: string, input: Record<string, unknown>) {
  const hospitalId = await getHospitalId(actor.ownerId);
  const claim: any = await InsuranceClaim.findOne({ _id: id, hospitalId });
  if (!claim) throw new Error("Insurance claim not found");
  const nextStatus = String(input.status);
  const allowedTransitions: Record<string, string[]> = {
    draft: ["submitted", "cancelled"],
    submitted: ["under_review", "approved", "partially_approved", "rejected", "cancelled"],
    under_review: ["approved", "partially_approved", "rejected", "cancelled"],
    approved: ["settled"],
    partially_approved: ["settled"],
    rejected: [],
    settled: [],
    cancelled: [],
  };
  if (claim.status !== nextStatus && !allowedTransitions[claim.status]?.includes(nextStatus)) {
    throw new Error(`Cannot change claim status from ${claim.status} to ${nextStatus}`);
  }

  const approvedAmount =
    input.approvedAmount !== undefined ? Number(input.approvedAmount) : claim.approvedAmount;
  const settledAmount =
    input.settledAmount !== undefined ? Number(input.settledAmount) : claim.settledAmount;
  if (approvedAmount > claim.claimedAmount)
    throw new Error("Approved amount cannot exceed claimed amount");
  if (settledAmount > approvedAmount)
    throw new Error("Settled amount cannot exceed approved amount");

  claim.status = nextStatus as typeof claim.status;
  claim.approvedAmount = approvedAmount;
  claim.settledAmount = settledAmount;
  if (input.rejectionReason !== undefined) claim.rejectionReason = String(input.rejectionReason);
  if (input.insurerReference !== undefined) claim.insurerReference = String(input.insurerReference);
  if (input.notes !== undefined) claim.notes = String(input.notes);
  if (nextStatus === "submitted" && !claim.submittedAt) claim.submittedAt = new Date();
  if (["approved", "partially_approved", "rejected"].includes(nextStatus))
    claim.reviewedAt = new Date();
  if (nextStatus === "settled") claim.settledAt = new Date();
  claim.set("updatedBy", toObjectId(actor.ownerId));
  await claim.save();

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "INSURANCE_TPA",
    event:
      nextStatus === "approved" || nextStatus === "settled"
        ? "APPROVE"
        : nextStatus === "rejected"
          ? "REJECT"
          : "STATUS_CHANGE",
    recordId: String(claim._id),
    senderId: String(actor.ownerId),
    senderType: "HOSPITAL_USER",
    title: "Insurance Claim Status Updated",
    message: `Insurance claim ${claim.claimNumber} status changed to ${nextStatus}.`,
    priority: nextStatus === "rejected" ? "URGENT" : "HIGH",
    actionUrl: `/dashboard/hospital/insurance/${claim._id}`,
    metadata: { patientId: String(claim.patientId), status: nextStatus },
  });
  return claim;
}

export async function getInsuranceSummary(actor: Actor) {
  const hospitalId = await getHospitalId(actor.ownerId);
  const [providers, policies, claims, claimTotals] = await Promise.all([
    InsuranceProvider.countDocuments({ hospitalId, status: "active" }),
    PatientInsurancePolicy.countDocuments({ hospitalId, status: "active" }),
    InsuranceClaim.countDocuments({ hospitalId }),
    InsuranceClaim.aggregate([
      { $match: { hospitalId } },
      {
        $group: {
          _id: null,
          totalClaimed: { $sum: "$claimedAmount" },
          totalApproved: { $sum: "$approvedAmount" },
          totalSettled: { $sum: "$settledAmount" },
        },
      },
    ]),
  ]);
  const statusCounts = await InsuranceClaim.aggregate([
    { $match: { hospitalId } },
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]);
  return {
    activeProviders: providers,
    activePolicies: policies,
    totalClaims: claims,
    totalClaimed: claimTotals[0]?.totalClaimed || 0,
    totalApproved: claimTotals[0]?.totalApproved || 0,
    totalSettled: claimTotals[0]?.totalSettled || 0,
    claimsByStatus: statusCounts.reduce(
      (acc: Record<string, number>, item: { _id: string; count: number }) => {
        acc[item._id] = item.count;
        return acc;
      },
      {},
    ),
  };
}
