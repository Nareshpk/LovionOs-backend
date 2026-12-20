import type { Request, Response, NextFunction } from "express";

import {
  acceptEmergencyIPDRequest,
  createEmergencyIPDRequest,
  getEmergencyIPDRequest,
  getEmergencyRequestByEmergency,
  listEmergencyIPDRequests,
  rejectEmergencyIPDRequest,
  RequestError,
} from "./emergency-ipd-request.service";

// =====================================================
// AUTH REQUEST
// =====================================================

type AuthRequest = Request & {
  authUser?: {
    id?: string;
  };
};

// =====================================================
// HELPERS
// =====================================================

function getUserId(req: AuthRequest): string {
  const id = req.authUser?.id;

  if (!id) {
    throw new RequestError("Unauthenticated user", 401);
  }

  return id;
}

function getParam(value: string | string[] | undefined, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new RequestError(`Invalid ${field}`);
  }

  return value.trim();
}

function getBody(req: Request): Record<string, unknown> {
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    throw new RequestError("Request body must be a valid JSON object");
  }

  return req.body as Record<string, unknown>;
}

function getQueryString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

// =====================================================
// ASYNC WRAPPER
// =====================================================

type ControllerFunction = (req: AuthRequest, res: Response) => Promise<unknown>;

const wrap = (fn: ControllerFunction) => (req: Request, res: Response, next: NextFunction) => {
  Promise.resolve(fn(req as AuthRequest, res)).catch(next);
};

// =====================================================
// STANDARD RESPONSE
// =====================================================

function successResponse(res: Response, data: unknown, message = "Success") {
  return res.status(200).json({
    success: true,
    message,
    data,
  });
}

// =====================================================
// CREATE EMERGENCY IPD REQUEST
// POST /api/hospital/emergency-ipd-requests
// =====================================================

export const createRequest = wrap(async (req, res) => {
  const user = getUserId(req);
  const body = getBody(req);

  if (typeof body.emergencyId !== "string") {
    throw new RequestError("Emergency ID is required");
  }

  if (body.reason !== undefined && typeof body.reason !== "string") {
    throw new RequestError("Reason must be a string");
  }

  const data = await createEmergencyIPDRequest(
    user,
    body.emergencyId.trim(),
    body.reason as string | undefined,
  );

  return res.status(201).json({
    success: true,
    message: "Emergency IPD request created successfully",
    data,
  });
});

// =====================================================
// LIST EMERGENCY IPD REQUESTS
// GET /api/hospital/emergency-ipd-requests
// =====================================================

export const listRequests = wrap(async (req, res) => {
  const user = getUserId(req);

  const status = getQueryString(req.query.status, "PENDING").toUpperCase();

  const allowedStatuses = ["PENDING", "ACCEPTED", "REJECTED", "COMPLETED", "ALL"];

  if (!allowedStatuses.includes(status)) {
    throw new RequestError(`Invalid status. Allowed values: ${allowedStatuses.join(", ")}`);
  }

  const data = await listEmergencyIPDRequests(user, status);

  return successResponse(res, data, "Emergency IPD requests fetched successfully");
});

// =====================================================
// GET REQUEST BY ID
// GET /api/hospital/emergency-ipd-requests/:id
// =====================================================

export const getRequest = wrap(async (req, res) => {
  const user = getUserId(req);

  const requestId = getParam(req.params.id, "request ID");

  const data = await getEmergencyIPDRequest(user, requestId);

  return successResponse(res, data, "Emergency IPD request fetched successfully");
});

// =====================================================
// GET REQUEST BY EMERGENCY ID
// GET /api/hospital/emergency-ipd-requests/by-emergency/:emergencyId
// =====================================================

export const getByEmergency = wrap(async (req, res) => {
  const user = getUserId(req);

  const emergencyId = getParam(req.params.emergencyId, "Emergency ID");

  const data = await getEmergencyRequestByEmergency(user, emergencyId);

  return successResponse(res, data, "Emergency IPD request fetched successfully");
});

// =====================================================
// ACCEPT EMERGENCY IPD REQUEST
// PATCH /api/hospital/emergency-ipd-requests/:id/accept
//
// IMPORTANT:
// This only changes PENDING -> ACCEPTED.
// It does NOT create an IPD admission.
// =====================================================

export const acceptRequest = wrap(async (req, res) => {
  const user = getUserId(req);

  const requestId = getParam(req.params.id, "request ID");

  const data = await acceptEmergencyIPDRequest(user, requestId);

  return successResponse(
    res,
    data,
    "Emergency IPD request accepted. Continue with the IPD Admission form.",
  );
});

// =====================================================
// REJECT EMERGENCY IPD REQUEST
// PATCH /api/hospital/emergency-ipd-requests/:id/reject
// =====================================================

export const rejectRequest = wrap(async (req, res) => {
  const user = getUserId(req);
  const body = getBody(req);

  const requestId = getParam(req.params.id, "request ID");

  if (typeof body.rejectionReason !== "string" || !body.rejectionReason.trim()) {
    throw new RequestError("Rejection reason is required");
  }

  const data = await rejectEmergencyIPDRequest(user, requestId, body.rejectionReason.trim());

  return successResponse(res, data, "Emergency IPD request rejected successfully");
});
