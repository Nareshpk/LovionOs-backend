import type { Request, Response, NextFunction } from "express";

import {
  validateCreateEmergency,
  validateUpdateEmergency,
  validateTriage,
  validateDoctorAssignment,
  validateVitals,
  validateTreatment,
  validateBedAllocation,
  validateDischarge,
} from "./emergency.validation";

import * as EmergencyService from "./emergency.service";

interface AuthenticatedRequest extends Request {
  authUser?: {
    id: string;
  };
}

function getOwnerId(req: Request): string {
  const authReq = req as AuthenticatedRequest;

  if (!authReq.authUser?.id) {
    const error = new Error("Unauthorized.") as Error & {
      statusCode?: number;
    };

    error.statusCode = 401;
    throw error;
  }

  return authReq.authUser.id;
}

function getEmergencyId(req: Request): string {
  const id = req.params.id;

  if (!id || Array.isArray(id)) {
    const error = new Error("Invalid emergency ID.") as Error & {
      statusCode?: number;
    };

    error.statusCode = 400;
    throw error;
  }

  return id;
}

function sendValidationError(res: Response, errors: string[]) {
  return res.status(400).json({
    success: false,
    message: "Validation failed.",
    errors,
  });
}

// =====================================================
// CREATE EMERGENCY
// POST /api/hospital/emergency
// =====================================================

export const createEmergency = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validation = validateCreateEmergency(req.body);

    if (!validation.valid) {
      return sendValidationError(res, validation.errors);
    }

    const result = await EmergencyService.createEmergency(getOwnerId(req), validation.value);

    return res.status(201).json({
      success: true,
      message: "Emergency registered successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

// =====================================================
// UPDATE EMERGENCY
// PUT /api/hospital/emergency/:id
// =====================================================

export const updateEmergencyRecord = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validation = validateUpdateEmergency(req.body);

    if (!validation.valid) {
      return sendValidationError(res, validation.errors);
    }

    const result = await EmergencyService.updateEmergency(
      getOwnerId(req),
      getEmergencyId(req),
      validation.value,
    );

    return res.status(200).json({
      success: true,
      message: "Emergency updated successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

// =====================================================
// GET ALL EMERGENCIES
// GET /api/hospital/emergency
// =====================================================

export const getEmergencies = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await EmergencyService.getEmergencies(getOwnerId(req), {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: String(req.query.search || ""),
      status: req.query.status ? String(req.query.status) : undefined,
      triageLevel: req.query.triageLevel ? String(req.query.triageLevel) : undefined,
    });

    return res.status(200).json({
      success: true,
      data: result.emergencies,
      pagination: result.pagination,
    });
  } catch (error) {
    return next(error);
  }
};

// =====================================================
// EMERGENCY DASHBOARD
// GET /api/hospital/emergency/dashboard
// =====================================================

export const getEmergencyDashboard = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await EmergencyService.getEmergencyDashboard(getOwnerId(req));

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

// =====================================================
// GET SINGLE EMERGENCY
// GET /api/hospital/emergency/:id
// =====================================================

export const getEmergencyById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await EmergencyService.getEmergencyById(getOwnerId(req), getEmergencyId(req));

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

// =====================================================
// UPDATE TRIAGE
// PATCH /api/hospital/emergency/:id/triage
// =====================================================

export const updateTriage = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validation = validateTriage(req.body);

    if (!validation.valid) {
      return sendValidationError(res, validation.errors);
    }

    const result = await EmergencyService.updateTriage(
      getOwnerId(req),
      getEmergencyId(req),
      validation.value.triageLevel,
    );

    return res.status(200).json({
      success: true,
      message: "Triage level updated successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

// =====================================================
// ASSIGN DOCTOR
// PATCH /api/hospital/emergency/:id/assign-doctor
// =====================================================

export const assignDoctor = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validation = validateDoctorAssignment(req.body);

    if (!validation.valid) {
      return sendValidationError(res, validation.errors);
    }

    const result = await EmergencyService.assignDoctor(
      getOwnerId(req),
      getEmergencyId(req),
      validation.value.doctorId,
    );

    return res.status(200).json({
      success: true,
      message: "Doctor assigned successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

// =====================================================
// ADD VITALS
// POST /api/hospital/emergency/:id/vitals
// =====================================================

export const addVitals = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validation = validateVitals(req.body);

    if (!validation.valid) {
      return sendValidationError(res, validation.errors);
    }

    const result = await EmergencyService.addVitals(
      getOwnerId(req),
      getEmergencyId(req),
      validation.value,
    );

    return res.status(201).json({
      success: true,
      message: "Vitals recorded successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

// =====================================================
// ADD TREATMENT
// POST /api/hospital/emergency/:id/treatments
// =====================================================

export const addTreatment = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validation = validateTreatment(req.body);

    if (!validation.valid) {
      return sendValidationError(res, validation.errors);
    }

    const result = await EmergencyService.addTreatment(
      getOwnerId(req),
      getEmergencyId(req),
      validation.value,
    );

    return res.status(201).json({
      success: true,
      message: "Treatment added successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

// =====================================================
// ALLOCATE BED
// POST /api/hospital/emergency/:id/allocate-bed
// =====================================================

export const allocateBed = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validation = validateBedAllocation(req.body);

    if (!validation.valid) {
      return sendValidationError(res, validation.errors);
    }

    const result = await EmergencyService.allocateBed(
      getOwnerId(req),
      getEmergencyId(req),
      validation.value.wardId,
      validation.value.bedId,
    );

    return res.status(200).json({
      success: true,
      message: "Emergency bed allocated successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

// =====================================================
// DISCHARGE EMERGENCY
// POST /api/hospital/emergency/:id/discharge
// =====================================================

export const dischargeEmergency = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validation = validateDischarge(req.body);

    if (!validation.valid) {
      return sendValidationError(res, validation.errors);
    }

    const result = await EmergencyService.dischargeEmergency(
      getOwnerId(req),
      getEmergencyId(req),
      validation.value.dischargeSummary,
    );

    return res.status(200).json({
      success: true,
      message: "Emergency patient discharged successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};
