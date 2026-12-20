import mongoose from "mongoose";

import Hospital from "../hospitals/hospital.model";
import HospitalDepartment from "../hospital-departments/department.model";
import HospitalWard from "./ward.model";

import type { WardInput } from "./ward.validation";

interface WardFilters {
  page?: number;
  limit?: number;
  search?: string;
  wardType?: string;
  departmentId?: string;
  status?: string;
}

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET OWNER'S HOSPITAL
const getOwnerHospital = async (ownerId: string) => {
  return Hospital.findOne({
    ownerId: new mongoose.Types.ObjectId(ownerId),
  }).select("_id");
};

// VALIDATE DEPARTMENT BELONGS TO HOSPITAL
const validateDepartment = async (
  departmentId: string | undefined,
  hospitalId: mongoose.Types.ObjectId,
) => {
  if (!departmentId) return;

  if (!mongoose.Types.ObjectId.isValid(departmentId)) {
    throw new Error("Invalid department ID");
  }

  const department = await HospitalDepartment.findOne({
    _id: departmentId,
    hospitalId,
  }).select("_id");

  if (!department) {
    throw new Error("Department not found in this hospital");
  }
};

// CREATE WARD
export const createWard = async (ownerId: string, wardData: WardInput) => {
  const hospital = await getOwnerHospital(ownerId);

  if (!hospital) {
    throw new Error("Hospital not found for this user");
  }

  await validateDepartment(wardData.departmentId, hospital._id);

  return HospitalWard.create({
    ...wardData,
    hospitalId: hospital._id,
    departmentId: wardData.departmentId || null,
    wardCode: wardData.wardCode.trim().toUpperCase(),
  });
};

// GET ALL WARDS
export const getWards = async (ownerId: string, filters: WardFilters) => {
  const hospital = await getOwnerHospital(ownerId);

  if (!hospital) {
    throw new Error("Hospital not found for this user");
  }

  const page = Math.max(1, filters.page || 1);
  const limit = Math.min(100, Math.max(1, filters.limit || 10));
  const skip = (page - 1) * limit;

  const query: Record<string, any> = {
    hospitalId: hospital._id,
  };

  if (filters.wardType) {
    query.wardType = filters.wardType;
  }

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.departmentId) {
    if (!mongoose.Types.ObjectId.isValid(filters.departmentId)) {
      throw new Error("Invalid department ID");
    }

    query.departmentId = new mongoose.Types.ObjectId(filters.departmentId);
  }

  if (filters.search?.trim()) {
    const searchRegex = new RegExp(escapeRegex(filters.search.trim()), "i");

    query.$or = [
      { wardName: searchRegex },
      { wardCode: searchRegex },
      { wardType: searchRegex },
      { floor: searchRegex },
      { nurseInCharge: searchRegex },
      { phone: searchRegex },
    ];
  }

  const [wards, total] = await Promise.all([
    HospitalWard.find(query)
      .populate("departmentId", "departmentName departmentCode")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    HospitalWard.countDocuments(query),
  ]);

  return {
    wards,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// GET WARD BY ID
export const getWardById = async (ownerId: string, wardId: string) => {
  if (!mongoose.Types.ObjectId.isValid(wardId)) {
    throw new Error("Invalid ward ID");
  }

  const hospital = await getOwnerHospital(ownerId);

  if (!hospital) {
    throw new Error("Hospital not found for this user");
  }

  return HospitalWard.findOne({
    _id: wardId,
    hospitalId: hospital._id,
  })
    .populate("departmentId", "departmentName departmentCode")
    .lean();
};

// UPDATE WARD
export const updateWard = async (ownerId: string, wardId: string, wardData: Partial<WardInput>) => {
  if (!mongoose.Types.ObjectId.isValid(wardId)) {
    throw new Error("Invalid ward ID");
  }

  const hospital = await getOwnerHospital(ownerId);

  if (!hospital) {
    throw new Error("Hospital not found for this user");
  }

  if (wardData.departmentId !== undefined) {
    await validateDepartment(wardData.departmentId, hospital._id);
  }

  const updateData = { ...wardData };

  if (updateData.wardCode) {
    updateData.wardCode = updateData.wardCode.trim().toUpperCase();
  }

  if (updateData.departmentId === "") {
    updateData.departmentId = undefined;
  }

  return HospitalWard.findOneAndUpdate(
    {
      _id: wardId,
      hospitalId: hospital._id,
    },
    {
      $set: {
        ...updateData,
        ...(wardData.departmentId === "" ? { departmentId: null } : {}),
      },
    },
    {
      new: true,
      runValidators: true,
    },
  ).populate("departmentId", "departmentName departmentCode");
};

// DELETE / DEACTIVATE WARD
export const deleteWard = async (ownerId: string, wardId: string) => {
  if (!mongoose.Types.ObjectId.isValid(wardId)) {
    throw new Error("Invalid ward ID");
  }

  const hospital = await getOwnerHospital(ownerId);

  if (!hospital) {
    throw new Error("Hospital not found for this user");
  }

  return HospitalWard.findOneAndUpdate(
    {
      _id: wardId,
      hospitalId: hospital._id,
    },
    {
      $set: { status: "INACTIVE" },
    },
    {
      new: true,
      runValidators: true,
    },
  );
};
