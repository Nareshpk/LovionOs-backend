import type { Response, NextFunction } from "express";
import type { AuthRequest } from "../../middleware/auth.middleware";
import * as RoomService from "./room.service";
import { validateCreateRoom, validateUpdateRoom } from "./room.validation";

function getUserId(req: AuthRequest): string {
  const userId = req.authUser?.id;
  if (!userId) {
    const error = new Error("Unauthorized: authenticated user not found.");
    (error as Error & { statusCode?: number }).statusCode = 401;
    throw error;
  }
  return userId;
}

export async function createRoom(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const validation = validateCreateRoom(req.body);
    if (!validation.valid || !validation.value) {
      return res.status(400).json({
        success: false,
        message: "Validation failed.",
        errors: validation.errors,
      });
    }

    const room = await RoomService.createRoom(getUserId(req), validation.value);
    return res.status(201).json({
      success: true,
      message: "Room created successfully.",
      room,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getRooms(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const result = await RoomService.getRooms(getUserId(req), {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      wardId: typeof req.query.wardId === "string" ? req.query.wardId : undefined,
      roomType: typeof req.query.roomType === "string" ? req.query.roomType : undefined,
      status: typeof req.query.status === "string" ? req.query.status : undefined,
    });

    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return next(error);
  }
}

export async function getRoomById(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const room = await RoomService.getRoomById(getUserId(req), req.params.id);
    return res.status(200).json({ success: true, room });
  } catch (error) {
    return next(error);
  }
}

export async function updateRoom(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const validation = validateUpdateRoom(req.body);

    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: "Validation failed.",
        errors: validation.errors,
      });
    }

    if (Object.keys(validation.value).length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one field is required for update.",
      });
    }

    const room = await RoomService.updateRoom(getUserId(req), req.params.id, validation.value);

    return res.status(200).json({
      success: true,
      message: "Room updated successfully.",
      room,
    });
  } catch (error) {
    return next(error);
  }
}

export async function deleteRoom(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const room = await RoomService.deleteRoom(getUserId(req), req.params.id);
    return res.status(200).json({
      success: true,
      message: "Room deactivated successfully.",
      room,
    });
  } catch (error) {
    return next(error);
  }
}
