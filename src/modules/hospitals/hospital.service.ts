import mongoose from "mongoose";
import Hospital from "./hospital.model";
import type { HospitalInput } from "./hospital.validation";

interface HospitalFilters {
  page?: number;
  limit?: number;
  search?: string;
  hospitalType?: string;
  status?: string;
}

export const createHospital = async (ownerId: string, hospitalData: HospitalInput) => {
  return Hospital.create({
    ...hospitalData,
    ownerId: new mongoose.Types.ObjectId(ownerId),
    hospitalCode: hospitalData.hospitalCode.toUpperCase(),
  });
};

export const getHospitals = async (ownerId: string, filters: HospitalFilters) => {
  const page = Math.max(1, filters.page || 1);
  const limit = Math.min(100, Math.max(1, filters.limit || 10));
  const skip = (page - 1) * limit;

  const query: Record<string, any> = {
    ownerId: new mongoose.Types.ObjectId(ownerId),
  };

  if (filters.hospitalType) {
    query.hospitalType = filters.hospitalType;
  }

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.search) {
    const escapedSearch = filters.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const searchRegex = new RegExp(escapedSearch, "i");

    query.$or = [
      { hospitalName: searchRegex },
      { hospitalCode: searchRegex },
      { registrationNumber: searchRegex },
      { email: searchRegex },
      { phone: searchRegex },
      { city: searchRegex },
      { state: searchRegex },
    ];
  }

  const [hospitals, total] = await Promise.all([
    Hospital.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),

    Hospital.countDocuments(query),
  ]);

  return {
    hospitals,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getHospitalById = async (ownerId: string, hospitalId: string) => {
  if (!mongoose.Types.ObjectId.isValid(hospitalId)) {
    throw new Error("Invalid hospital ID");
  }

  return Hospital.findOne({
    _id: hospitalId,
    ownerId: new mongoose.Types.ObjectId(ownerId),
  });
};

export const updateHospital = async (
  ownerId: string,
  hospitalId: string,
  hospitalData: Partial<HospitalInput>,
) => {
  if (!mongoose.Types.ObjectId.isValid(hospitalId)) {
    throw new Error("Invalid hospital ID");
  }

  const updateData = { ...hospitalData };

  if (updateData.hospitalCode) {
    updateData.hospitalCode = updateData.hospitalCode.toUpperCase();
  }

  return Hospital.findOneAndUpdate(
    {
      _id: hospitalId,
      ownerId: new mongoose.Types.ObjectId(ownerId),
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

// Soft delete: keep hospital data for historical records
export const deleteHospital = async (ownerId: string, hospitalId: string) => {
  if (!mongoose.Types.ObjectId.isValid(hospitalId)) {
    throw new Error("Invalid hospital ID");
  }

  return Hospital.findOneAndUpdate(
    {
      _id: hospitalId,
      ownerId: new mongoose.Types.ObjectId(ownerId),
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
