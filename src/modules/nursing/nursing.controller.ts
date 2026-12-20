import { NextFunction, Response, RequestHandler } from "express";

import { AuthRequest } from "../../middleware/auth.middleware";

import * as service from "./nursing.service";

import {
  validateIntakeOutput,
  validateMedicationAdministration,
  validateNursingNote,
  validateNursingTask,
  validateObservation,
  validateTaskUpdate,
  validateVital,
} from "./nursing.validation";

// =====================================================
// AUTH CONTEXT
// =====================================================

interface AuthContext {
  userId: string;
  ownerId: string;
}

/**
 * Get authenticated user details.
 * Uses req.authUser structure from authentication middleware.
 */
function auth(req: AuthRequest): AuthContext {
  const authenticatedUserId = req.authUser?.id;

  if (!authenticatedUserId) {
    const error: any = new Error("Unauthorized");
    error.statusCode = 401;
    throw error;
  }

  const userId = String(authenticatedUserId);

  return {
    userId,
    ownerId: userId,
  };
}

// =====================================================
// STANDARD API RESPONSE
// =====================================================

function send(res: Response, data: unknown, message = "Success", status = 200) {
  return res.status(status).json({
    success: true,
    message,
    data,
  });
}

// =====================================================
// ASYNC CONTROLLER WRAPPER
// =====================================================

function handler(fn: (req: AuthRequest, res: Response) => Promise<unknown>): RequestHandler {
  return (req, res, next: NextFunction) => {
    Promise.resolve(fn(req as AuthRequest, res)).catch(next);
  };
}

// =====================================================
// DASHBOARD
// =====================================================

export const getDashboard = handler(async (req, res) => {
  const { ownerId, userId } = auth(req);

  const result = await service.getNursingDashboard(ownerId, userId);

  return send(res, result, "Nursing dashboard loaded.");
});

// =====================================================
// VITAL SIGNS
// =====================================================

export const createVital = handler(async (req, res) => {
  const { ownerId, userId } = auth(req);

  const payload = validateVital(req.body);

  const result = await service.createVital(ownerId, userId, payload);

  return send(res, result, "Vital signs recorded.", 201);
});

export const listVitals = handler(async (req, res) => {
  const { ownerId, userId } = auth(req);

  const result = await service.listVitals(ownerId, userId, req.query as any);

  return send(res, result, "Vital signs loaded.");
});

// =====================================================
// NURSING NOTES
// =====================================================

export const createNote = handler(async (req, res) => {
  const { ownerId, userId } = auth(req);

  const payload = validateNursingNote(req.body);

  const result = await service.createNote(ownerId, userId, payload);

  return send(res, result, "Nursing note created.", 201);
});

export const listNotes = handler(async (req, res) => {
  const { ownerId, userId } = auth(req);

  const result = await service.listNotes(ownerId, userId, req.query as any);

  return send(res, result, "Nursing notes loaded.");
});

// =====================================================
// MEDICATION ADMINISTRATION - SINGLE
// =====================================================

export const createMedicationAdministration = handler(async (req, res) => {
  const { ownerId, userId } = auth(req);

  const payload = validateMedicationAdministration(req.body);

  const result = await service.createMedicationAdministration(ownerId, userId, payload);

  return send(res, result, "Medication administration recorded.", 201);
});

// =====================================================
// MEDICATION ADMINISTRATION - BULK
// =====================================================

export const createBulkMedicationAdministration = handler(async (req, res) => {
  const { ownerId, userId } = auth(req);

  const { patientId, admissionId, medicines } = req.body || {};

  if (!patientId) {
    const error: any = new Error("Patient ID is required.");
    error.statusCode = 400;
    throw error;
  }

  if (!admissionId) {
    const error: any = new Error("Admission ID is required.");
    error.statusCode = 400;
    throw error;
  }

  if (!Array.isArray(medicines) || medicines.length === 0) {
    const error: any = new Error("At least one medicine is required.");
    error.statusCode = 400;
    throw error;
  }

  if (medicines.length > 100) {
    const error: any = new Error("Maximum 100 medicines can be processed at a time.");
    error.statusCode = 400;
    throw error;
  }

  const result = await service.createBulkMedicationAdministration(ownerId, userId, {
    patientId,
    admissionId,
    medicines,
  });

  if (result.savedCount === 0) {
    return res.status(400).json({
      success: false,
      message: "Unable to save medication administration records.",
      data: result,
    });
  }

  return res.status(200).json({
    success: true,
    message:
      result.failedCount > 0
        ? "Some medication records were saved. Failed records are listed."
        : "All medication records saved successfully.",
    data: result,
  });
});

// =====================================================
// MEDICATION ADMINISTRATION - LIST
// =====================================================

export const listMedicationAdministrations = handler(async (req, res) => {
  const { ownerId, userId } = auth(req);

  const result = await service.listMedicationAdministrations(ownerId, userId, req.query as any);

  return send(res, result, "Medication administration records loaded.");
});

// =====================================================
// INTAKE & OUTPUT
// =====================================================

export const createIntakeOutput = handler(async (req, res) => {
  const { ownerId, userId } = auth(req);

  const payload = validateIntakeOutput(req.body);

  const result = await service.createIntakeOutput(ownerId, userId, payload);

  return send(res, result, "Intake/output recorded.", 201);
});

export const listIntakeOutput = handler(async (req, res) => {
  const { ownerId, userId } = auth(req);

  const result = await service.listIntakeOutput(ownerId, userId, req.query as any);

  return send(res, result, "Intake/output records loaded.");
});

// =====================================================
// NURSING TASKS
// =====================================================

export const createTask = handler(async (req, res) => {
  const { ownerId, userId } = auth(req);

  const payload = validateNursingTask(req.body);

  const result = await service.createTask(ownerId, userId, payload);

  return send(res, result, "Nursing task created.", 201);
});

export const listTasks = handler(async (req, res) => {
  const { ownerId, userId } = auth(req);

  const result = await service.listTasks(ownerId, userId, req.query as any);

  return send(res, result, "Nursing tasks loaded.");
});

export const updateTask = handler(async (req, res) => {
  const { ownerId, userId } = auth(req);

  const payload = validateTaskUpdate(req.body);

  const result = await service.updateTask(ownerId, userId, req.params.taskId, payload);

  return send(res, result, "Nursing task updated.");
});

// =====================================================
// PATIENT OBSERVATIONS
// =====================================================

export const createObservation = handler(async (req, res) => {
  const { ownerId, userId } = auth(req);

  const payload = validateObservation(req.body);

  const result = await service.createObservation(ownerId, userId, payload);

  return send(res, result, "Observation recorded.", 201);
});

export const listObservations = handler(async (req, res) => {
  const { ownerId, userId } = auth(req);

  const result = await service.listObservations(ownerId, userId, req.query as any);

  return send(res, result, "Observations loaded.");
});
