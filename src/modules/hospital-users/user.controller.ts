import type { Response, NextFunction } from "express";

import {
  createHospitalUser as createUserService,
  getHospitalUsers,
  getHospitalUserById,
  updateHospitalUser as updateUserService,
  resetHospitalUserPassword as resetPasswordService,
  deactivateHospitalUser,
} from "./user.service";
import { validateCreateHospitalUser, validateUpdateHospitalUser } from "./user.validation";
import { AuthRequest } from "../../middleware/auth.middleware";

export async function createHospitalUser(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const errors = validateCreateHospitalUser(req.body);
    if (errors.length) {
      res.status(400).json({ success: false, message: "Validation failed", errors });
      return;
    }
    const ownerId = req.authUser?.id;
    if (!ownerId) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }
    const user = await createUserService(ownerId, req.body);
    res.status(201).json({ success: true, user, message: "Hospital user created successfully" });
  } catch (error) {
    next(error);
  }
}

export async function getUsers(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const ownerId = req.authUser?.id;
    if (!ownerId) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }
    const result = await getHospitalUsers(ownerId, {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: String(req.query.search || ""),
      role: String(req.query.role || ""),
      status: String(req.query.status || ""),
      departmentId: String(req.query.departmentId || ""),
    });
    res.status(200).json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
}

export async function getUserDetails(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const ownerId = req.authUser?.id;
    if (!ownerId) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }
    const user = await getHospitalUserById(ownerId, req.params.id);
    res.status(200).json({ success: true, user });
  } catch (error) {
    next(error);
  }
}

export async function updateHospitalUser(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const errors = validateUpdateHospitalUser(req.body);
    if (errors.length) {
      res.status(400).json({ success: false, message: "Validation failed", errors });
      return;
    }
    const ownerId = req.authUser?.id;
    if (!ownerId) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }
    const user = await updateUserService(ownerId, req.params.id, req.body);
    res.status(200).json({ success: true, user, message: "Hospital user updated successfully" });
  } catch (error) {
    next(error);
  }
}

export async function resetUserPassword(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const ownerId = req.authUser?.id;
    if (!ownerId) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }
    const password = req.body?.newPassword;
    if (typeof password !== "string" || password.length < 8) {
      res.status(400).json({
        success: false,
        message: "newPassword is required and must be at least 8 characters",
      });
      return;
    }
    const result = await resetPasswordService(ownerId, req.params.id, password);
    res.status(200).json({ success: true, user: result, message: "Password reset successfully" });
  } catch (error) {
    next(error);
  }
}

export async function deactivateUser(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const ownerId = req.authUser?.id;
    if (!ownerId) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }
    const user = await deactivateHospitalUser(ownerId, req.params.id);
    res.status(200).json({ success: true, user, message: "User deactivated successfully" });
  } catch (error) {
    next(error);
  }
}
