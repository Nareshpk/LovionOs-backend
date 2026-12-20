import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

import SuperAdmin from "../modules/users/user.model";
import HospitalUser from "../modules/hospital-users/user.model";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  accountType: "SUPER_ADMIN" | "HOSPITAL";

  hospitalId?: string;
  departmentId?: string | null;
  profileType?: string;
  profileId?: string | null;
  mustChangePassword?: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthUser;
}

interface TokenPayload extends jwt.JwtPayload {
  sub: string;
  accountType: "SUPER_ADMIN" | "HOSPITAL";
  role: string;
  hospitalId?: string;
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const match = /^Bearer (.+)$/i.exec(req.headers.authorization || "");

    if (!match) {
      res.status(401).json({
        success: false,
        message: "Missing bearer token",
      });
      return;
    }

    const secret = process.env.JWT_SECRET;

    if (!secret || secret.length < 32) {
      throw new Error("Invalid JWT configuration");
    }

    const decoded = jwt.verify(match[1], secret);

    if (typeof decoded === "string") {
      res.status(401).json({
        success: false,
        message: "Invalid token",
      });
      return;
    }

    const payload = decoded as TokenPayload;

    if (
      typeof payload.sub !== "string" ||
      typeof payload.role !== "string" ||
      !["SUPER_ADMIN", "HOSPITAL"].includes(payload.accountType)
    ) {
      res.status(401).json({
        success: false,
        message: "Invalid token payload",
      });
      return;
    }

    /* ---------------------------------------
       SUPER ADMIN AUTHENTICATION
    ---------------------------------------- */

    if (payload.accountType === "SUPER_ADMIN") {
      if (payload.role !== "SUPER_ADMIN") {
        res.status(401).json({
          success: false,
          message: "Invalid Super Admin token",
        });
        return;
      }

      const admin = await SuperAdmin.findById(payload.sub).select(
        "_id name email phone role isActive",
      );

      if (!admin || !admin.isActive) {
        res.status(401).json({
          success: false,
          message: "Super Admin not found or inactive",
        });
        return;
      }

      req.authUser = {
        id: String(admin._id),
        name: admin.name,
        email: admin.email,
        role: "SUPER_ADMIN",
        accountType: "SUPER_ADMIN",
      };

      next();
      return;
    }

    /* ---------------------------------------
       HOSPITAL USER AUTHENTICATION
    ---------------------------------------- */

    if (payload.accountType !== "HOSPITAL" || typeof payload.hospitalId !== "string") {
      res.status(401).json({
        success: false,
        message: "Invalid hospital token",
      });
      return;
    }

    const user: any = await HospitalUser.findOne({
      _id: payload.sub,
      hospitalId: payload.hospitalId,
    }).select(
      "_id firstName lastName email phone role hospitalId departmentId linkedProfileType linkedProfileId status mustChangePassword",
    );

    if (!user || user.status !== "ACTIVE") {
      res.status(401).json({
        success: false,
        message: "Hospital user not found or inactive",
      });
      return;
    }

    if (user.role !== payload.role) {
      res.status(401).json({
        success: false,
        message: "User role has changed. Please log in again.",
      });
      return;
    }

    req.authUser = {
      id: String(user._id),
      name: `${user.firstName} ${user.lastName}`.trim(),
      email: user.email,
      role: user.role,
      accountType: "HOSPITAL",
      hospitalId: String(user.hospitalId),
      departmentId: user.departmentId ? String(user.departmentId) : null,
      profileType: user.linkedProfileType,
      profileId: user.linkedProfileId ? String(user.linkedProfileId) : null,
      mustChangePassword: Boolean(user.mustChangePassword),
    };

    next();
  } catch (error) {
    res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }
}

/* -----------------------------------------
   HOSPITAL ACCOUNT ONLY
------------------------------------------ */

export function requireHospitalAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  if (req.authUser?.accountType !== "HOSPITAL") {
    res.status(403).json({
      success: false,
      message: "Hospital account access required",
    });
    return;
  }

  next();
}

/* -----------------------------------------
   SUPER ADMIN ACCOUNT ONLY
------------------------------------------ */

export function requireSuperAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (req.authUser?.accountType !== "SUPER_ADMIN") {
    res.status(403).json({
      success: false,
      message: "Super Admin access required",
    });
    return;
  }

  next();
}
