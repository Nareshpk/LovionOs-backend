import mongoose from "mongoose";

import Hospital from "../hospitals/hospital.model";
import HospitalDepartment from "./department.model";

import type { DepartmentInput } from "./department.validation";

interface DepartmentFilters {
  page?: number;
  limit?: number;
  search?: string;
  departmentType?: string;
  status?: string;
}

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET OWNER'S HOSPITAL
const getOwnerHospital = async (ownerId: string) => {
  return Hospital.findOne({
    ownerId: new mongoose.Types.ObjectId(ownerId),
  }).select("_id");
};

// CREATE DEPARTMENT
export const createDepartment = async (ownerId: string, departmentData: DepartmentInput) => {
  const hospital = await getOwnerHospital(ownerId);

  if (!hospital) {
    throw new Error("Hospital not found for this user");
  }

  return HospitalDepartment.create({
    ...departmentData,
    hospitalId: hospital._id,
    departmentCode: departmentData.departmentCode.trim().toUpperCase(),
  });
};

// GET ALL DEPARTMENTS
export const getDepartments = async (ownerId: string, filters: DepartmentFilters) => {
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

  if (filters.departmentType) {
    query.departmentType = filters.departmentType;
  }

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.search?.trim()) {
    const searchRegex = new RegExp(escapeRegex(filters.search.trim()), "i");

    query.$or = [
      { departmentName: searchRegex },
      { departmentCode: searchRegex },
      { departmentType: searchRegex },
      { headOfDepartment: searchRegex },
      { email: searchRegex },
      { phone: searchRegex },
      { location: searchRegex },
    ];
  }

  const [departments, total] = await Promise.all([
    HospitalDepartment.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),

    HospitalDepartment.countDocuments(query),
  ]);

  return {
    departments,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// GET DEPARTMENT BY ID
export const getDepartmentById = async (ownerId: string, departmentId: string) => {
  if (!mongoose.Types.ObjectId.isValid(departmentId)) {
    throw new Error("Invalid department ID");
  }

  const hospital = await getOwnerHospital(ownerId);

  if (!hospital) {
    throw new Error("Hospital not found for this user");
  }

  return HospitalDepartment.findOne({
    _id: departmentId,
    hospitalId: hospital._id,
  }).lean();
};

// UPDATE DEPARTMENT
export const updateDepartment = async (
  ownerId: string,
  departmentId: string,
  departmentData: Partial<DepartmentInput>,
) => {
  if (!mongoose.Types.ObjectId.isValid(departmentId)) {
    throw new Error("Invalid department ID");
  }

  const hospital = await getOwnerHospital(ownerId);

  if (!hospital) {
    throw new Error("Hospital not found for this user");
  }

  const updateData = { ...departmentData };

  if (updateData.departmentCode) {
    updateData.departmentCode = updateData.departmentCode.trim().toUpperCase();
  }

  return HospitalDepartment.findOneAndUpdate(
    {
      _id: departmentId,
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

// DELETE / DEACTIVATE DEPARTMENT
export const deleteDepartment = async (ownerId: string, departmentId: string) => {
  if (!mongoose.Types.ObjectId.isValid(departmentId)) {
    throw new Error("Invalid department ID");
  }

  const hospital = await getOwnerHospital(ownerId);

  if (!hospital) {
    throw new Error("Hospital not found for this user");
  }

  return HospitalDepartment.findOneAndUpdate(
    {
      _id: departmentId,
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
