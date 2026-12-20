import mongoose, { Types } from "mongoose";
import { OTRoom, OTRoomStatus } from "./ot.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";

import { PaginationQuery, CreateOTRoomInput, UpdateOTRoomInput } from "./ot.types";

const Hospital = () => mongoose.model("Hospital");

const oid = (id: string) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error("Invalid ID");
  }

  return new Types.ObjectId(id);
};

// Same hospital-owner pattern as ICU service
export async function getOTActor(userId: string) {
  const hospital: any = await Hospital()
    .findOne({ ownerId: oid(userId) })
    .select("_id ownerId")
    .lean();

  if (!hospital) {
    throw new Error("Hospital not found for this user");
  }

  return {
    userId: oid(userId),
    ownerId: hospital.ownerId,
    hospitalId: hospital._id,
  };
}

function pageArgs(q: PaginationQuery) {
  const page = Math.max(1, Number(q.page) || 1);

  const limit = Math.min(100, Math.max(1, Number(q.limit) || 10));

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

async function list(filter: any, q: PaginationQuery) {
  const { page, limit, skip } = pageArgs(q);

  const [items, total] = await Promise.all([
    OTRoom.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),

    OTRoom.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// Create OT Room
export async function createRoom(actor: any, input: CreateOTRoomInput) {
  const roomNumber = input.roomNumber.trim();

  const existing = await OTRoom.findOne({
    hospitalId: actor.hospitalId,
    roomNumber: {
      $regex: `^${roomNumber.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
      $options: "i",
    },
  });

  if (existing) {
    throw new Error("OT room number already exists");
  }

  const room = await OTRoom.create({
    ...input,
    roomNumber,
    hospitalId: actor.hospitalId,
    createdBy: actor.userId,
  });
  await notifyModuleEventSafely({
    hospitalId: String(actor.hospitalId),
    module: "OPERATION_THEATRE",
    event: "CREATE",
    recordId: String(room._id),
    recordNumber: room.roomNumber,
    senderId: String(actor.userId),
    senderType: "HOSPITAL_USER",
    title: "Operation Theatre Room Created",
    message: `OT room ${room.roomNumber} was created.`,
    priority: "MEDIUM",
    actionUrl: `/dashboard/hospital/operation-theatre/${room._id}`,
  });
  return room;
}

// List OT Rooms
export async function listRooms(actor: any, q: PaginationQuery) {
  const filter: any = {
    hospitalId: actor.hospitalId,
    isActive: true,
  };

  if (q.status) {
    filter.status = q.status;
  }

  if (q.roomType) {
    filter.roomType = q.roomType;
  }

  if (q.search?.trim()) {
    const search = q.search.trim();

    filter.$or = [
      { roomNumber: { $regex: search, $options: "i" } },
      { roomName: { $regex: search, $options: "i" } },
      { floor: { $regex: search, $options: "i" } },
    ];
  }

  return list(filter, q);
}

// Get single OT Room
export async function getRoom(actor: any, roomId: string) {
  const room = await OTRoom.findOne({
    _id: oid(roomId),
    hospitalId: actor.hospitalId,
    isActive: true,
  }).lean();

  if (!room) {
    throw new Error("OT room not found");
  }

  return room;
}

// Update OT Room
export async function updateRoom(actor: any, roomId: string, input: UpdateOTRoomInput) {
  const room = await OTRoom.findOne({
    _id: oid(roomId),
    hospitalId: actor.hospitalId,
    isActive: true,
  });

  if (!room) {
    throw new Error("OT room not found");
  }

  if (input.roomNumber) {
    const duplicate = await OTRoom.findOne({
      _id: { $ne: room._id },
      hospitalId: actor.hospitalId,
      roomNumber: {
        $regex: `^${input.roomNumber.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        $options: "i",
      },
    });

    if (duplicate) {
      throw new Error("OT room number already exists");
    }
  }

  // Room identity and equipment should not be changed
  // while an operation is using the room.
  if (room.status === "OCCUPIED") {
    throw new Error("Cannot update an occupied OT room");
  }

  room.set({
    ...input,
    updatedBy: actor.userId,
  });

  await room.save();
  await notifyModuleEventSafely({
    hospitalId: String(actor.hospitalId),
    module: "OPERATION_THEATRE",
    event: "UPDATE",
    recordId: String(room._id),
    recordNumber: room.roomNumber,
    senderId: String(actor.userId),
    senderType: "HOSPITAL_USER",
    title: "Operation Theatre Room Updated",
    message: `OT room ${room.roomNumber} was updated.`,
    priority: "MEDIUM",
    actionUrl: `/dashboard/hospital/operation-theatre/${room._id}`,
  });

  return room;
}

// Update room status
export async function updateRoomStatus(actor: any, roomId: string, status: OTRoomStatus) {
  const room = await OTRoom.findOne({
    _id: oid(roomId),
    hospitalId: actor.hospitalId,
    isActive: true,
  });

  if (!room) {
    throw new Error("OT room not found");
  }

  if (room.status === "OCCUPIED") {
    throw new Error("Cannot change status of an occupied OT room");
  }

  if (status === "OCCUPIED") {
    throw new Error("OT room occupancy is managed by booking");
  }

  room.status = status;
  room.updatedBy = actor.userId;

  await room.save();
  await notifyModuleEventSafely({
    hospitalId: String(actor.hospitalId),
    module: "OPERATION_THEATRE",
    event: "UPDATE",
    recordId: String(room._id),
    recordNumber: room.roomNumber,
    senderId: String(actor.userId),
    senderType: "HOSPITAL_USER",
    title: "Operation Theatre Room Status Updated",
    message: `OT room ${room.roomNumber} status was updated to ${status}.`,
    priority: "MEDIUM",
    actionUrl: `/dashboard/hospital/operation-theatre/${room._id}`,
  });
  await notifyModuleEventSafely({
    hospitalId: String(actor.hospitalId),
    module: "OPERATION_THEATRE",
    event: "STATUS_CHANGE",
    recordId: String(room._id),
    recordNumber: room.roomNumber,
    senderId: String(actor.userId),
    senderType: "HOSPITAL_USER",
    title: "Operation Theatre Room Status Updated",
    message: `OT room ${room.roomNumber} status changed to ${room.status}.`,
    priority: "MEDIUM",
    actionUrl: `/dashboard/hospital/operation-theatre/${room._id}`,
    metadata: { status: room.status },
  });

  return room;
}

// Deactivate room
export async function deactivateRoom(actor: any, roomId: string) {
  const room = await OTRoom.findOne({
    _id: oid(roomId),
    hospitalId: actor.hospitalId,
    isActive: true,
  });

  if (!room) {
    throw new Error("OT room not found");
  }

  if (room.status === "OCCUPIED") {
    throw new Error("Cannot deactivate an occupied OT room");
  }

  // Future booking conflict validation will also be added
  // when OT Booking module is implemented.

  room.isActive = false;
  room.updatedBy = actor.userId;

  await room.save();
  await notifyModuleEventSafely({
    hospitalId: String(actor.hospitalId),
    module: "OPERATION_THEATRE",
    event: "DELETE",
    recordId: String(room._id),
    recordNumber: room.roomNumber,
    senderId: String(actor.userId),
    senderType: "HOSPITAL_USER",
    title: "Operation Theatre Room Deactivated",
    message: `OT room ${room.roomNumber} was deactivated.`,
    priority: "MEDIUM",
    actionUrl: `/dashboard/hospital/operation-theatre/${room._id}`,
  });
  await notifyModuleEventSafely({
    hospitalId: String(actor.hospitalId),
    module: "OPERATION_THEATRE",
    event: "STATUS_CHANGE",
    recordId: String(room._id),
    recordNumber: room.roomNumber,
    senderId: String(actor.userId),
    senderType: "HOSPITAL_USER",
    title: "Operation Theatre Room Status Updated",
    message: `OT room ${room.roomNumber} status changed to ${room.status}.`,
    priority: "MEDIUM",
    actionUrl: `/dashboard/hospital/operation-theatre/${room._id}`,
    metadata: { status: room.status },
  });

  return room;
}
