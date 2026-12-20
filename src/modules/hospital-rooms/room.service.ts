import mongoose from "mongoose";
import Hospital from "../hospitals/hospital.model";
import HospitalWard from "../hospital-wards/ward.model";
import HospitalBed from "../hospital-beds/bed.model";
import HospitalRoom from "./room.model";
import type { CreateRoomInput, UpdateRoomInput } from "./room.validation";

type Id = string;

class RoomServiceError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "RoomServiceError";
    this.statusCode = statusCode;
  }
}

const fail = (message: string, statusCode = 400): never => {
  throw new RoomServiceError(message, statusCode);
};

const isValidId = (id: unknown): id is string =>
  typeof id === "string" && mongoose.Types.ObjectId.isValid(id);

async function getHospitalId(ownerId: Id): Promise<mongoose.Types.ObjectId> {
  if (!isValidId(ownerId)) fail("Invalid authenticated user ID", 401);

  const hospital = await Hospital.findOne({
    ownerId: new mongoose.Types.ObjectId(ownerId),
  }).select("_id");

  if (!hospital) fail("Hospital not found for this user", 404);
  return hospital._id;
}

async function findActiveWard(hospitalId: mongoose.Types.ObjectId, wardId: string) {
  if (!isValidId(wardId)) fail("Invalid ward ID");

  const ward = await HospitalWard.findOne({
    _id: wardId,
    hospitalId,
    status: "ACTIVE",
  }).select("_id wardName wardCode floor status");

  if (!ward) fail("Active ward not found", 404);
  return ward;
}

async function ensureRoomHasNoBeds(
  hospitalId: mongoose.Types.ObjectId,
  wardId: mongoose.Types.ObjectId,
  roomNumber: string,
) {
  // Existing HospitalBed stores roomNumber as a string; it does not store roomId.
  const count = await HospitalBed.countDocuments({
    hospitalId,
    wardId,
    roomNumber: roomNumber.toUpperCase(),
  });
  return count;
}

export async function createRoom(ownerId: Id, payload: CreateRoomInput) {
  const hospitalId = await getHospitalId(ownerId);
  const ward = await findActiveWard(hospitalId, payload.wardId);
  const roomNumber = payload.roomNumber.trim().toUpperCase();

  const existing = await HospitalRoom.findOne({
    hospitalId,
    wardId: ward._id,
    roomNumber,
  }).select("_id");

  if (existing) fail("A room with this room number already exists in the selected ward", 409);

  const room = await HospitalRoom.create({
    hospitalId,
    wardId: ward._id,
    roomNumber,
    roomType: payload.roomType || "GENERAL",
    floor: payload.floor?.trim() || ward.floor || "",
    description: payload.description?.trim() || "",
    status: "ACTIVE",
  });

  return room;
}

export async function getRooms(
  ownerId: Id,
  filters: {
    page?: number;
    limit?: number;
    search?: string;
    wardId?: string;
    roomType?: string;
    status?: string;
  } = {},
) {
  const hospitalId = await getHospitalId(ownerId);
  const page = Math.max(1, Math.floor(filters.page || 1));
  const limit = Math.min(100, Math.max(1, Math.floor(filters.limit || 10)));

  const query: Record<string, unknown> = { hospitalId };

  if (filters.wardId) {
    if (!isValidId(filters.wardId)) fail("Invalid ward ID");
    query.wardId = filters.wardId;
  }

  if (filters.status) {
    if (!["ACTIVE", "INACTIVE"].includes(filters.status)) fail("Invalid room status");
    query.status = filters.status;
  }

  if (filters.roomType) {
    if (!["GENERAL", "PRIVATE", "SEMI_PRIVATE", "ICU", "OTHER"].includes(filters.roomType)) {
      fail("Invalid room type");
    }
    query.roomType = filters.roomType;
  }

  if (filters.search?.trim()) {
    const escaped = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.$or = [
      { roomNumber: { $regex: escaped, $options: "i" } },
      { description: { $regex: escaped, $options: "i" } },
    ];
  }

  const [data, total] = await Promise.all([
    HospitalRoom.find(query)
      .populate("wardId", "wardName wardCode wardType floor")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    HospitalRoom.countDocuments(query),
  ]);

  return {
    data,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getRoomById(ownerId: Id, roomId: Id) {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidId(roomId)) fail("Invalid room ID");

  const room = await HospitalRoom.findOne({ _id: roomId, hospitalId }).populate(
    "wardId",
    "wardName wardCode wardType floor",
  );

  if (!room) fail("Room not found", 404);
  return room;
}

export async function updateRoom(ownerId: Id, roomId: Id, payload: UpdateRoomInput) {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidId(roomId)) fail("Invalid room ID");

  const room = await HospitalRoom.findOne({ _id: roomId, hospitalId });
  if (!room) fail("Room not found", 404);

  const nextWardId = payload.wardId || String(room.wardId);
  const nextRoomNumber = payload.roomNumber || room.roomNumber;

  if (payload.wardId && String(room.wardId) !== payload.wardId) {
    await findActiveWard(hospitalId, payload.wardId);

    const assignedBeds = await ensureRoomHasNoBeds(hospitalId, room.wardId, room.roomNumber);
    if (assignedBeds > 0) {
      fail("Cannot move this room to another ward while beds are assigned to it");
    }
  }

  if (
    nextRoomNumber.toUpperCase() !== room.roomNumber.toUpperCase() ||
    nextWardId !== String(room.wardId)
  ) {
    const assignedBeds = await ensureRoomHasNoBeds(hospitalId, room.wardId, room.roomNumber);
    if (assignedBeds > 0) {
      fail("Cannot change ward or room number while beds are assigned to this room");
    }
  }

  if (payload.wardId) room.wardId = new mongoose.Types.ObjectId(payload.wardId);
  if (payload.roomNumber !== undefined) room.roomNumber = payload.roomNumber.trim().toUpperCase();
  if (payload.roomType !== undefined) room.roomType = payload.roomType;
  if (payload.floor !== undefined) room.floor = payload.floor.trim();
  if (payload.description !== undefined) room.description = payload.description.trim();

  if (payload.status !== undefined) {
    if (payload.status === "INACTIVE") {
      const occupiedBeds = await HospitalBed.countDocuments({
        hospitalId,
        wardId: room.wardId,
        roomNumber: room.roomNumber,
        status: "OCCUPIED",
      });
      if (occupiedBeds > 0) fail("Cannot deactivate a room with occupied beds");

      const assignedBeds = await ensureRoomHasNoBeds(hospitalId, room.wardId, room.roomNumber);
      if (assignedBeds > 0) {
        fail("Cannot deactivate this room while beds are assigned. Move or remove the beds first.");
      }
    }
    room.status = payload.status;
  }

  await room.save();
  return room;
}

export async function deleteRoom(ownerId: Id, roomId: Id) {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidId(roomId)) fail("Invalid room ID");

  const room = await HospitalRoom.findOne({ _id: roomId, hospitalId });
  if (!room) fail("Room not found", 404);

  const assignedBeds = await ensureRoomHasNoBeds(hospitalId, room.wardId, room.roomNumber);
  if (assignedBeds > 0) {
    fail("Cannot deactivate this room while beds are assigned. Move or remove the beds first.");
  }

  room.status = "INACTIVE";
  await room.save();

  return room;
}
