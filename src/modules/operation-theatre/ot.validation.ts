import { Request, Response, NextFunction } from "express";
import { Types } from "mongoose";

export function validateBody(required: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    for (const key of required) {
      const value = req.body?.[key];

      if (value === undefined || value === null || String(value).trim() === "") {
        return res.status(400).json({
          success: false,
          message: `${key} is required`,
        });
      }
    }

    next();
  };
}

export function validateObjectIdParams(...keys: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    for (const key of keys) {
      if (!Types.ObjectId.isValid(req.params[key])) {
        return res.status(400).json({
          success: false,
          message: `Invalid ${key}`,
        });
      }
    }

    next();
  };
}

export function validateRoomStatus(req: Request, res: Response, next: NextFunction) {
  const allowed = ["AVAILABLE", "MAINTENANCE", "CLEANING"];

  if (!allowed.includes(req.body?.status)) {
    return res.status(400).json({
      success: false,
      message: `Status must be one of: ${allowed.join(", ")}`,
    });
  }

  next();
}
