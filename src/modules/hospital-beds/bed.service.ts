import { Types } from "mongoose";

import Hospital from "../hospitals/hospital.model";
import HospitalWard from "../hospital-wards/ward.model";
import HospitalRoom from "../hospital-rooms/room.model";
import HospitalBed from "./bed.model";

import type { BedInput } from "./bed.validation";
import type { BedType } from "./bed.model";

// ==================================================
// TYPES
// ==================================================

// roomId is required when creating a new bed.
type BedInputWithRoom = BedInput & {
  roomId: string;
};

// ==================================================
// HTTP ERROR
// ==================================================

class HttpError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
  }
}

// ==================================================
// CONSTANTS
// ==================================================

const BED_TYPES = [
  "GENERAL",
  "PRIVATE",
  "SEMI_PRIVATE",
  "ICU",
  "NICU",
  "PICU",
  "EMERGENCY",
  "MATERNITY",
  "ISOLATION",
  "SPECIALITY",
] as const;

const BED_STATUSES = ["AVAILABLE", "OCCUPIED", "RESERVED", "MAINTENANCE"] as const;

const BED_TYPE_PREFIX: Record<BedType, string> = {
  GENERAL: "GEN",
  PRIVATE: "PRI",
  SEMI_PRIVATE: "SEM",
  ICU: "ICU",
  NICU: "NIC",
  PICU: "PIC",
  EMERGENCY: "EMR",
  MATERNITY: "MAT",
  ISOLATION: "ISO",
  SPECIALITY: "SPC",
};

// ==================================================
// HELPERS
// ==================================================

function assertObjectId(id: string, label: string): void {
  if (!id || !Types.ObjectId.isValid(id)) {
    throw new HttpError(`Invalid ${label}.`);
  }
}

function normalizeRoomNumber(roomNumber?: string): string {
  return roomNumber?.trim().toUpperCase() || "";
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function validateBedType(bedType?: string): void {
  if (bedType !== undefined && !BED_TYPES.includes(bedType as (typeof BED_TYPES)[number])) {
    throw new HttpError("Invalid bed type.");
  }
}

function validateBedStatus(status?: string): void {
  if (status !== undefined && !BED_STATUSES.includes(status as (typeof BED_STATUSES)[number])) {
    throw new HttpError("Invalid bed status.");
  }
}

// ==================================================
// GET HOSPITAL
// ==================================================

async function getOwnerHospital(ownerId: string) {
  assertObjectId(ownerId, "authenticated user ID");

  const hospital = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  }).select("_id");

  if (!hospital) {
    throw new HttpError("Hospital profile not found for this user.", 404);
  }

  return hospital;
}

// ==================================================
// GET ACTIVE WARD
// ==================================================

async function getHospitalWard(wardId: string, hospitalId: Types.ObjectId) {
  assertObjectId(wardId, "wardId");

  const ward = await HospitalWard.findOne({
    _id: new Types.ObjectId(wardId),
    hospitalId,
    status: "ACTIVE",
  }).select("_id wardName wardCode wardType floor totalBeds status");

  if (!ward) {
    throw new HttpError("Active ward not found in this hospital.", 404);
  }

  return ward;
}

// ==================================================
// VALIDATE ROOM BY ROOM ID
// ==================================================

async function getHospitalRoom(roomId: string, wardId: Types.ObjectId, hospitalId: Types.ObjectId) {
  assertObjectId(roomId, "roomId");

  const room = await HospitalRoom.findOne({
    _id: new Types.ObjectId(roomId),
    hospitalId,
    wardId,
    status: "ACTIVE",
  }).select("_id hospitalId wardId roomNumber roomType floor status");

  if (!room) {
    throw new HttpError(
      "Active room not found in the selected ward. Please select a valid room.",
      404,
    );
  }

  return room;
}

// ==================================================
// GENERATE BED NUMBER & BED CODE
// ==================================================

function generateBedIdentifiers(bedType: BedType) {
  const prefix = BED_TYPE_PREFIX[bedType];

  // Generate a new MongoDB ObjectId.
  const suffix = new Types.ObjectId().toString().slice(-8).toUpperCase();

  return {
    bedNumber: `BED-${suffix}`,
    bedCode: `${prefix}-${suffix}`,
  };
}

// ==================================================
// POPULATE CONFIGURATION
// ==================================================

const BED_POPULATE = [
  {
    path: "wardId",
    select: "wardName wardCode wardType floor",
  },
  {
    path: "roomId",
    select: "roomNumber roomType floor wardId",
  },
];

// ==================================================
// BED FILTERS
// ==================================================

export interface BedFilters {
  page?: number;
  limit?: number;
  search?: string;
  wardId?: string;
  roomId?: string;
  roomNumber?: string;
  bedType?: string;
  status?: string;
}

// ==================================================
// CREATE BED
// ==================================================

export async function createBed(ownerId: string, input: BedInputWithRoom) {
  const hospital = await getOwnerHospital(ownerId);

  // Validate ward
  const ward = await getHospitalWard(input.wardId, hospital._id);

  // Validate bed type and status
  validateBedType(input.bedType);
  validateBedStatus(input.status);

  // IPD manages OCCUPIED status.
  if (input.status === "OCCUPIED") {
    throw new HttpError(
      "Beds cannot be created with OCCUPIED status. Use IPD admission to allocate a bed.",
      409,
    );
  }

  // Validate selected room using roomId
  const room = await getHospitalRoom(input.roomId, ward._id, hospital._id);

  // Generate identifiers on backend
  const identifiers = generateBedIdentifiers(input.bedType);

  try {
    const bed = await HospitalBed.create({
      hospitalId: hospital._id,
      wardId: ward._id,

      // NEW: Save Room ObjectId
      roomId: room._id,

      // Auto-generated fields
      bedNumber: identifiers.bedNumber,
      bedCode: identifiers.bedCode,

      bedType: input.bedType,

      // Get room details from Room collection
      roomNumber: normalizeRoomNumber(room.roomNumber),
      floor: room.floor || input.floor.trim(),

      dailyCharge: input.dailyCharge ?? 0,
      status: input.status || "AVAILABLE",
      notes: input.notes || "",
    });

    return bed.populate(BED_POPULATE);
  } catch (error: unknown) {
    // Handle MongoDB duplicate key error
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      throw new HttpError("Generated Bed Code already exists. Please try again.", 409);
    }

    throw error;
  }
}

// ==================================================
// GET ALL BEDS
// ==================================================

export async function getBeds(ownerId: string, filters: BedFilters = {}) {
  const hospital = await getOwnerHospital(ownerId);

  const page = Math.max(1, Math.floor(Number(filters.page) || 1));

  const limit = Math.min(100, Math.max(1, Math.floor(Number(filters.limit) || 10)));

  const query: Record<string, any> = {
    hospitalId: hospital._id,
  };

  // Ward filter
  if (filters.wardId) {
    assertObjectId(filters.wardId, "wardId");

    query.wardId = new Types.ObjectId(filters.wardId);
  }

  // Room ID filter
  if (filters.roomId) {
    assertObjectId(filters.roomId, "roomId");

    query.roomId = new Types.ObjectId(filters.roomId);
  }

  // Room Number filter (backward compatibility)
  if (filters.roomNumber?.trim()) {
    query.roomNumber = normalizeRoomNumber(filters.roomNumber);
  }

  // Bed type filter
  if (filters.bedType) {
    validateBedType(filters.bedType);
    query.bedType = filters.bedType;
  }

  // Bed status filter
  if (filters.status) {
    validateBedStatus(filters.status);
    query.status = filters.status;
  }

  // Search filter
  if (filters.search?.trim()) {
    const regex = new RegExp(escapeRegex(filters.search.trim()), "i");

    query.$or = [
      { bedNumber: regex },
      { bedCode: regex },
      { roomNumber: regex },
      { floor: regex },
      { bedType: regex },
    ];
  }

  const [beds, total] = await Promise.all([
    HospitalBed.find(query)
      .populate(BED_POPULATE)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),

    HospitalBed.countDocuments(query),
  ]);

  return {
    beds,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// ==================================================
// GET BED BY ID
// ==================================================

export async function getBedById(ownerId: string, bedId: string) {
  const hospital = await getOwnerHospital(ownerId);

  assertObjectId(bedId, "bed ID");

  const bed = await HospitalBed.findOne({
    _id: new Types.ObjectId(bedId),
    hospitalId: hospital._id,
  }).populate(BED_POPULATE);

  if (!bed) {
    throw new HttpError("Bed not found.", 404);
  }

  return bed;
}

// ==================================================
// UPDATE BED
// ==================================================

export async function updateBed(ownerId: string, bedId: string, input: Partial<BedInputWithRoom>) {
  const hospital = await getOwnerHospital(ownerId);

  assertObjectId(bedId, "bed ID");

  const bed = await HospitalBed.findOne({
    _id: new Types.ObjectId(bedId),
    hospitalId: hospital._id,
  });

  if (!bed) {
    throw new HttpError("Bed not found.", 404);
  }

  validateBedType(input.bedType);
  validateBedStatus(input.status);

  // IPD controls OCCUPIED status.
  if (input.status === "OCCUPIED") {
    throw new HttpError("OCCUPIED status can only be assigned through IPD admission.", 409);
  }

  // Bed Number and Bed Code are immutable.
  // Do not allow manually changing generated identifiers.

  // Resolve next ward
  const nextWardId = input.wardId
    ? (await getHospitalWard(input.wardId, hospital._id))._id
    : (bed.wardId as Types.ObjectId);

  // Resolve next room ID
  const currentRoomId = bed.roomId ? String(bed.roomId) : "";

  const nextRoomId = input.roomId ? input.roomId : currentRoomId;

  if (!nextRoomId) {
    throw new HttpError("Room ID is missing for this bed. Please select a room.", 400);
  }

  // Validate destination room belongs to selected ward
  const room = await getHospitalRoom(nextRoomId, nextWardId, hospital._id);

  const nextRoomNumber = normalizeRoomNumber(room.roomNumber);

  // Check whether location changed
  const locationChanged =
    String(nextWardId) !== String(bed.wardId) || String(room._id) !== currentRoomId;

  // Never move an occupied bed between rooms or wards.
  if (bed.status === "OCCUPIED" && locationChanged) {
    throw new HttpError(
      "Cannot change the ward or room of an occupied bed. Transfer the patient through IPD.",
      409,
    );
  }

  // Update ward and room references
  bed.wardId = nextWardId;
  bed.roomId = room._id;

  // Keep room number synchronized
  bed.roomNumber = nextRoomNumber;

  // Keep floor synchronized with Room
  bed.floor = room.floor || bed.floor;

  // Update bed type
  if (input.bedType !== undefined) {
    bed.bedType = input.bedType;
  }

  // Update floor only when explicitly provided
  // and Room does not provide a floor.
  if (input.floor !== undefined && !room.floor) {
    bed.floor = input.floor.trim();
  }

  // Update daily charge
  if (input.dailyCharge !== undefined) {
    bed.dailyCharge = input.dailyCharge;
  }

  // Update notes
  if (input.notes !== undefined) {
    bed.notes = input.notes;
  }

  // Prevent changing status of an occupied bed manually.
  if (input.status !== undefined) {
    if (bed.status === "OCCUPIED") {
      throw new HttpError("Occupied bed status must be updated through IPD.", 409);
    }

    bed.status = input.status;
  }

  await bed.save();

  return bed.populate(BED_POPULATE);
}

// ==================================================
// DELETE BED
// ==================================================

export async function deleteBed(ownerId: string, bedId: string) {
  const hospital = await getOwnerHospital(ownerId);

  assertObjectId(bedId, "bed ID");

  const bed = await HospitalBed.findOne({
    _id: new Types.ObjectId(bedId),
    hospitalId: hospital._id,
  });

  if (!bed) {
    throw new HttpError("Bed not found.", 404);
  }

  if (bed.status === "OCCUPIED") {
    throw new HttpError(
      "Occupied beds cannot be deleted. Discharge or transfer the patient first.",
      409,
    );
  }

  if (bed.status === "RESERVED") {
    throw new HttpError("Reserved beds cannot be deleted. Cancel the reservation first.", 409);
  }

  await bed.deleteOne();

  return {
    message: "Bed deleted successfully.",
  };
}
