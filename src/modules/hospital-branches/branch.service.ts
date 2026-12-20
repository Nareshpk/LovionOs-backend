import mongoose from "mongoose";

import Hospital from "../hospitals/hospital.model";
import HospitalBranch from "./branch.model";

import type { BranchInput } from "./branch.validation";

interface BranchFilters {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
}

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET OWNER'S HOSPITAL
const getOwnerHospital = async (ownerId: string) => {
  return Hospital.findOne({
    ownerId: new mongoose.Types.ObjectId(ownerId),
  }).select("_id");
};

// CREATE BRANCH
export const createBranch = async (ownerId: string, branchData: BranchInput) => {
  const hospital = await getOwnerHospital(ownerId);

  if (!hospital) {
    throw new Error("Hospital not found for this user");
  }

  return HospitalBranch.create({
    ...branchData,
    hospitalId: hospital._id,
    branchCode: branchData.branchCode.trim().toUpperCase(),
  });
};

// GET ALL BRANCHES
export const getBranches = async (ownerId: string, filters: BranchFilters) => {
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

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.search?.trim()) {
    const searchRegex = new RegExp(escapeRegex(filters.search.trim()), "i");

    query.$or = [
      { branchName: searchRegex },
      { branchCode: searchRegex },
      { registrationNumber: searchRegex },
      { contactPerson: searchRegex },
      { email: searchRegex },
      { phone: searchRegex },
      { city: searchRegex },
      { state: searchRegex },
    ];
  }

  const [branches, total] = await Promise.all([
    HospitalBranch.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),

    HospitalBranch.countDocuments(query),
  ]);

  return {
    branches,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// GET BRANCH BY ID
export const getBranchById = async (ownerId: string, branchId: string) => {
  if (!mongoose.Types.ObjectId.isValid(branchId)) {
    throw new Error("Invalid branch ID");
  }

  const hospital = await getOwnerHospital(ownerId);

  if (!hospital) {
    throw new Error("Hospital not found for this user");
  }

  return HospitalBranch.findOne({
    _id: branchId,
    hospitalId: hospital._id,
  }).lean();
};

// UPDATE BRANCH
export const updateBranch = async (
  ownerId: string,
  branchId: string,
  branchData: Partial<BranchInput>,
) => {
  if (!mongoose.Types.ObjectId.isValid(branchId)) {
    throw new Error("Invalid branch ID");
  }

  const hospital = await getOwnerHospital(ownerId);

  if (!hospital) {
    throw new Error("Hospital not found for this user");
  }

  const updateData = { ...branchData };

  if (updateData.branchCode) {
    updateData.branchCode = updateData.branchCode.trim().toUpperCase();
  }

  return HospitalBranch.findOneAndUpdate(
    {
      _id: branchId,
      hospitalId: hospital._id,
    },
    {
      $set: updateData,
    },
    {
      new: true,
      runValidators: true,
    },
  );
};

// DELETE / DEACTIVATE BRANCH
export const deleteBranch = async (ownerId: string, branchId: string) => {
  if (!mongoose.Types.ObjectId.isValid(branchId)) {
    throw new Error("Invalid branch ID");
  }

  const hospital = await getOwnerHospital(ownerId);

  if (!hospital) {
    throw new Error("Hospital not found for this user");
  }

  return HospitalBranch.findOneAndUpdate(
    {
      _id: branchId,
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
