import mongoose from "mongoose";

export type RoomType = "GENERAL" | "PRIVATE" | "SEMI_PRIVATE" | "ICU" | "OTHER";
export type RoomStatus = "ACTIVE" | "INACTIVE";

export interface CreateRoomInput {
  wardId: string;
  roomNumber: string;
  roomType?: RoomType;
  floor?: string;
  description?: string;
}

export interface UpdateRoomInput {
  wardId?: string;
  roomNumber?: string;
  roomType?: RoomType;
  floor?: string;
  description?: string;
  status?: RoomStatus;
}

const ROOM_TYPES: RoomType[] = [
  "GENERAL",
  "PRIVATE",
  "SEMI_PRIVATE",
  "ICU",
  "OTHER",
];

const ROOM_STATUSES: RoomStatus[] = ["ACTIVE", "INACTIVE"];

export function validateCreateRoom(body: unknown): {
  valid: boolean;
  errors: string[];
  value: CreateRoomInput | null;
} {
  const errors: string[] = [];
  const data = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;

  const wardId = typeof data.wardId === "string" ? data.wardId.trim() : "";
  const roomNumber = typeof data.roomNumber === "string" ? data.roomNumber.trim() : "";
  const roomType = data.roomType === undefined ? "GENERAL" : data.roomType;
  const floor = data.floor === undefined ? "" : data.floor;
  const description = data.description === undefined ? "" : data.description;

  if (!mongoose.Types.ObjectId.isValid(wardId)) errors.push("Valid wardId is required.");
  if (!roomNumber) errors.push("roomNumber is required.");
  if (roomNumber.length > 40) errors.push("roomNumber cannot exceed 40 characters.");
  if (typeof roomType !== "string" || !ROOM_TYPES.includes(roomType as RoomType)) {
    errors.push(`roomType must be one of: ${ROOM_TYPES.join(", ")}.`);
  }
  if (typeof floor !== "string") errors.push("floor must be a string.");
  if (typeof description !== "string") errors.push("description must be a string.");
  if (typeof floor === "string" && floor.length > 40) errors.push("floor cannot exceed 40 characters.");
  if (typeof description === "string" && description.length > 1000) {
    errors.push("description cannot exceed 1000 characters.");
  }

  if (errors.length) return { valid: false, errors, value: null };

  return {
    valid: true,
    errors: [],
    value: {
      wardId,
      roomNumber: roomNumber.toUpperCase(),
      roomType: roomType as RoomType,
      floor: (floor as string).trim(),
      description: (description as string).trim(),
    },
  };
}

export function validateUpdateRoom(body: unknown): {
  valid: boolean;
  errors: string[];
  value: UpdateRoomInput;
} {
  const errors: string[] = [];
  const data = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const value: UpdateRoomInput = {};

  if (data.wardId !== undefined) {
    if (typeof data.wardId !== "string" || !mongoose.Types.ObjectId.isValid(data.wardId)) {
      errors.push("wardId must be a valid MongoDB ID.");
    } else {
      value.wardId = data.wardId;
    }
  }

  if (data.roomNumber !== undefined) {
    if (typeof data.roomNumber !== "string" || !data.roomNumber.trim()) {
      errors.push("roomNumber must be a non-empty string.");
    } else if (data.roomNumber.trim().length > 40) {
      errors.push("roomNumber cannot exceed 40 characters.");
    } else {
      value.roomNumber = data.roomNumber.trim().toUpperCase();
    }
  }

  if (data.roomType !== undefined) {
    if (typeof data.roomType !== "string" || !ROOM_TYPES.includes(data.roomType as RoomType)) {
      errors.push(`roomType must be one of: ${ROOM_TYPES.join(", ")}.`);
    } else {
      value.roomType = data.roomType as RoomType;
    }
  }

  if (data.floor !== undefined) {
    if (typeof data.floor !== "string" || data.floor.length > 40) {
      errors.push("floor must be a string of at most 40 characters.");
    } else {
      value.floor = data.floor.trim();
    }
  }

  if (data.description !== undefined) {
    if (typeof data.description !== "string" || data.description.length > 1000) {
      errors.push("description must be a string of at most 1000 characters.");
    } else {
      value.description = data.description.trim();
    }
  }

  if (data.status !== undefined) {
    if (typeof data.status !== "string" || !ROOM_STATUSES.includes(data.status as RoomStatus)) {
      errors.push(`status must be one of: ${ROOM_STATUSES.join(", ")}.`);
    } else {
      value.status = data.status as RoomStatus;
    }
  }

  return { valid: errors.length === 0, errors, value };
}
