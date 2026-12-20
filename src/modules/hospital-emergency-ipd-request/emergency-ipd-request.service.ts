import { Types } from "mongoose";

import Hospital from "../hospitals/hospital.model";
import Emergency from "../hospital-emergency/emergency.model";
import EmergencyIPDRequest from "./emergency-ipd-request.model";

// IMPORTANT:
// Change this import path if your IPD module folder has a different name.
import { IPDAdmission } from "../hospital-ipd/ipd.models";

// =====================================================
// ERROR
// =====================================================

export class RequestError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "RequestError";
    this.statusCode = statusCode;
  }
}

// =====================================================
// OBJECT ID VALIDATION
// =====================================================

const validId = (id: unknown): id is string =>
  typeof id === "string" && /^[a-fA-F0-9]{24}$/.test(id);

// =====================================================
// HOSPITAL
// =====================================================

async function getHospital(ownerId: string) {
  if (!validId(ownerId)) {
    throw new RequestError("Invalid authenticated user ID", 401);
  }

  const hospital = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  }).select("_id");

  if (!hospital) {
    throw new RequestError("Hospital not found for this user", 404);
  }

  return hospital;
}

// =====================================================
// HELPERS
// =====================================================

function ensureOpen(status: string, ipdAdmissionId?: Types.ObjectId | null) {
  if (ipdAdmissionId || status === "ADMITTED") {
    throw new RequestError("Patient is already admitted to IPD", 409);
  }

  const allowedStatuses = ["WAITING", "UNDER_TREATMENT"];

  if (!allowedStatuses.includes(status)) {
    throw new RequestError(
      "Only WAITING or UNDER_TREATMENT Emergency records can be sent to IPD",
      409,
    );
  }
}

async function populateRequest(requestId: string) {
  const request = await EmergencyIPDRequest.findById(requestId)
    .populate("patientId")
    .populate("doctorId")
    .populate("emergencyId")
    .populate("ipdAdmissionId");

  if (!request) {
    throw new RequestError("Emergency IPD request not found.", 404);
  }

  return request;
}

// =====================================================
// CREATE EMERGENCY IPD REQUEST
// =====================================================

export async function createEmergencyIPDRequest(
  ownerId: string,
  emergencyId: string,
  reasonInput?: string,
) {
  const hospital = await getHospital(ownerId);

  if (!validId(emergencyId)) {
    throw new RequestError("Invalid Emergency ID");
  }

  const emergency = await Emergency.findOne({
    _id: new Types.ObjectId(emergencyId),
    hospitalId: hospital._id,
  });

  if (!emergency) {
    throw new RequestError("Emergency record not found", 404);
  }

  ensureOpen(emergency.status, emergency.ipdAdmissionId);

  const reason = (reasonInput || emergency.chiefComplaint || "").trim();

  if (!reason) {
    throw new RequestError("Request reason is required");
  }

  // Check existing active request.
  const activeRequest = await EmergencyIPDRequest.findOne({
    hospitalId: hospital._id,
    emergencyId: emergency._id,
    status: {
      $in: ["PENDING", "ACCEPTED"],
    },
  });

  if (activeRequest) {
    return populateRequest(activeRequest);
  }

  // Create new request.
  try {
    const created = await EmergencyIPDRequest.create({
      hospitalId: hospital._id,
      emergencyId: emergency._id,
      patientId: emergency.patientId,
      doctorId: emergency.doctorId || null,
      reason,
      status: "PENDING",
      requestedBy: new Types.ObjectId(ownerId),
      requestedAt: new Date(),
    });

    return populateRequest(created);
  } catch (error: any) {
    // Handle concurrent duplicate request.
    if (error?.code === 11000) {
      const existing = await EmergencyIPDRequest.findOne({
        hospitalId: hospital._id,
        emergencyId: emergency._id,
        status: {
          $in: ["PENDING", "ACCEPTED"],
        },
      });

      if (existing) {
        return populateRequest(existing);
      }
    }

    throw error;
  }
}

// =====================================================
// LIST EMERGENCY IPD REQUESTS
// =====================================================

export async function listEmergencyIPDRequests(ownerId: string, statusInput = "PENDING") {
  const hospital = await getHospital(ownerId);

  const allowedStatuses = ["PENDING", "ACCEPTED", "REJECTED", "COMPLETED", "ALL"];

  const status = allowedStatuses.includes(statusInput) ? statusInput : "PENDING";

  const query: Record<string, unknown> = {
    hospitalId: hospital._id,
  };

  if (status !== "ALL") {
    query.status = status;
  }

  return EmergencyIPDRequest.find(query)
    .populate("patientId")
    .populate("doctorId")
    .populate("emergencyId")
    .populate("ipdAdmissionId")
    .sort({ requestedAt: -1 })
    .lean();
}

// =====================================================
// GET REQUEST BY ID
// =====================================================

export async function getEmergencyIPDRequest(ownerId: string, requestId: string) {
  const hospital = await getHospital(ownerId);

  if (!validId(requestId)) {
    throw new RequestError("Invalid request ID");
  }

  const doc = await EmergencyIPDRequest.findOne({
    _id: new Types.ObjectId(requestId),
    hospitalId: hospital._id,
  })
    .populate("patientId")
    .populate("doctorId")
    .populate("emergencyId")
    .populate("ipdAdmissionId");

  if (!doc) {
    throw new RequestError("IPD request not found", 404);
  }

  return doc;
}

// =====================================================
// GET REQUEST BY EMERGENCY ID
// =====================================================

export async function getEmergencyRequestByEmergency(ownerId: string, emergencyId: string) {
  const hospital = await getHospital(ownerId);

  if (!validId(emergencyId)) {
    throw new RequestError("Invalid Emergency ID");
  }

  return EmergencyIPDRequest.findOne({
    hospitalId: hospital._id,
    emergencyId: new Types.ObjectId(emergencyId),
  })
    .populate("patientId")
    .populate("doctorId")
    .populate("emergencyId")
    .populate("ipdAdmissionId")
    .sort({ createdAt: -1 })
    .lean();
}

// =====================================================
// ACCEPT REQUEST
// Accepting does NOT create an IPD admission.
// =====================================================

export async function acceptEmergencyIPDRequest(ownerId: string, requestId: string) {
  const hospital = await getHospital(ownerId);

  if (!validId(requestId)) {
    throw new RequestError("Invalid request ID");
  }

  const request = await EmergencyIPDRequest.findOne({
    _id: new Types.ObjectId(requestId),
    hospitalId: hospital._id,
    status: "PENDING",
  });

  if (!request) {
    throw new RequestError("Request is not pending or was already reviewed", 409);
  }

  const emergency = await Emergency.findOne({
    _id: request.emergencyId,
    hospitalId: hospital._id,
  });

  if (!emergency) {
    throw new RequestError("Linked Emergency record not found", 404);
  }

  ensureOpen(emergency.status, emergency.ipdAdmissionId);

  const updated = await EmergencyIPDRequest.findOneAndUpdate(
    {
      _id: request._id,
      hospitalId: hospital._id,
      status: "PENDING",
    },
    {
      $set: {
        status: "ACCEPTED",
        reviewedBy: new Types.ObjectId(ownerId),
        reviewedAt: new Date(),
        rejectionReason: "",
      },
    },
    {
      new: true,
      runValidators: true,
    },
  );

  if (!updated) {
    throw new RequestError("Request was already reviewed", 409);
  }

  return populateRequest(updated);
}

// =====================================================
// REJECT REQUEST
// =====================================================

export async function rejectEmergencyIPDRequest(
  ownerId: string,
  requestId: string,
  reasonInput: string,
) {
  const hospital = await getHospital(ownerId);

  if (!validId(requestId)) {
    throw new RequestError("Invalid request ID");
  }

  const reason = (reasonInput || "").trim();

  if (!reason) {
    throw new RequestError("Rejection reason is required");
  }

  const updated = await EmergencyIPDRequest.findOneAndUpdate(
    {
      _id: new Types.ObjectId(requestId),
      hospitalId: hospital._id,
      status: "PENDING",
    },
    {
      $set: {
        status: "REJECTED",
        rejectionReason: reason,
        reviewedBy: new Types.ObjectId(ownerId),
        reviewedAt: new Date(),
      },
    },
    {
      new: true,
      runValidators: true,
    },
  );

  if (!updated) {
    throw new RequestError("Request is not pending or was already reviewed", 409);
  }

  return populateRequest(updated);
}

// =====================================================
// COMPLETE EMERGENCY IPD REQUEST
//
// Call ONLY after IPDAdmission.create() succeeds.
//
// This function does not create an admission.
// =====================================================

export async function completeEmergencyIPDRequest(
  ownerId: string,
  requestId: string,
  admissionId: string,
) {
  const hospital = await getHospital(ownerId);

  if (!validId(requestId) || !validId(admissionId)) {
    throw new RequestError("Invalid request or admission ID");
  }

  const requestObjectId = new Types.ObjectId(requestId);
  const admissionObjectId = new Types.ObjectId(admissionId);

  // 1. Find the request.
  const request = await EmergencyIPDRequest.findOne({
    _id: requestObjectId,
    hospitalId: hospital._id,
  });

  if (!request) {
    throw new RequestError("Emergency IPD request not found", 404);
  }

  // 2. Idempotency check.
  // Same request + same admission can safely be retried.
  if (request.status === "COMPLETED") {
    if (String(request.ipdAdmissionId) === admissionId.toLowerCase()) {
      return request;
    }

    throw new RequestError("Request is already completed with another admission", 409);
  }

  if (request.status !== "ACCEPTED") {
    throw new RequestError("Only accepted requests can be completed", 409);
  }

  // 3. Verify that the admission really exists
  // and belongs to this hospital.
  const admission = await IPDAdmission.findOne({
    _id: admissionObjectId,
    hospitalId: hospital._id,
    status: "ADMITTED",
  }).select("_id patientId emergencyId admissionNumber");

  if (!admission) {
    throw new RequestError("Created IPD admission not found in this hospital", 404);
  }

  // 4. Verify patient and Emergency references.
  if (String(admission.patientId) !== String(request.patientId)) {
    throw new RequestError("Admission patient does not match Emergency request", 409);
  }

  if (!admission.emergencyId || String(admission.emergencyId) !== String(request.emergencyId)) {
    throw new RequestError("Admission Emergency ID does not match request", 409);
  }

  // 5. Load Emergency record.
  const emergency = await Emergency.findOne({
    _id: request.emergencyId,
    hospitalId: hospital._id,
  });

  if (!emergency) {
    throw new RequestError("Linked Emergency record not found", 404);
  }

  // 6. Do not overwrite another admission.
  if (emergency.ipdAdmissionId && String(emergency.ipdAdmissionId) !== admissionId.toLowerCase()) {
    throw new RequestError("Emergency record is already linked to another admission", 409);
  }

  const previousEmergencyStatus = emergency.status;

  // 7. Link Emergency record first.
  // Permit retry if it is already linked to this same admission.
  let emergencyUpdated = false;

  if (
    String(emergency.ipdAdmissionId || "") !== admissionId.toLowerCase() ||
    emergency.status !== "ADMITTED"
  ) {
    const result = await Emergency.updateOne(
      {
        _id: emergency._id,
        hospitalId: hospital._id,
        status: previousEmergencyStatus,
        $or: [
          { ipdAdmissionId: null },
          { ipdAdmissionId: { $exists: false } },
          { ipdAdmissionId: admissionObjectId },
        ],
      },
      {
        $set: {
          status: "ADMITTED",
          ipdAdmissionId: admissionObjectId,
        },
      },
    );

    if (result.modifiedCount !== 1 && result.matchedCount !== 1) {
      throw new RequestError("Emergency record could not be linked to this admission", 409);
    }

    emergencyUpdated = result.modifiedCount === 1;
  }

  // 8. Complete request.
  try {
    const updated = await EmergencyIPDRequest.findOneAndUpdate(
      {
        _id: request._id,
        hospitalId: hospital._id,
        status: "ACCEPTED",
        $or: [
          { ipdAdmissionId: null },
          { ipdAdmissionId: { $exists: false } },
          { ipdAdmissionId: admissionObjectId },
        ],
      },
      {
        $set: {
          status: "COMPLETED",
          ipdAdmissionId: admissionObjectId,
        },
      },
      {
        new: true,
        runValidators: true,
      },
    );

    if (!updated) {
      throw new RequestError("Request completion failed or request was changed", 409);
    }

    return updated;
  } catch (error) {
    // 9. Best-effort compensation.
    // Do not modify Emergency if it was already linked
    // to this same admission before this call.
    if (emergencyUpdated) {
      try {
        await Emergency.updateOne(
          {
            _id: emergency._id,
            hospitalId: hospital._id,
            ipdAdmissionId: admissionObjectId,
            status: "ADMITTED",
          },
          {
            $set: {
              status: previousEmergencyStatus,
            },
            $unset: {
              ipdAdmissionId: "",
            },
          },
        );
      } catch (rollbackError) {
        console.error("Emergency IPD rollback failed:", rollbackError);
      }
    }

    throw error;
  }
}
