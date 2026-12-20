import mongoose from "mongoose";
import Medicine from "./medicine.model";
import type { MedicineInput } from "./medicine.validation";
import { notifyModuleEventSafely } from "../notifications/notification.service";

interface MedicineFilters {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
}

export const createMedicine = async (ownerId: string, medicineData: MedicineInput) => {
  const medicine = await Medicine.create({
    ...medicineData,
    ownerId,
  });
  await notifyModuleEventSafely({
    hospitalId: String(ownerId),
    module: "MEDICINES",
    event: "CREATE",
    recordId: String(medicine._id),
    recordNumber: medicine.batchNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "New Medicine Added",
    message: `Medicine ${medicine.name} was added.`,
    priority: "MEDIUM",
    actionUrl: `/dashboard/hospital/medicines/${medicine._id}`,
  });
  return medicine;
};

export const getMedicines = async (ownerId: string, filters: MedicineFilters) => {
  const page = Math.max(1, filters.page || 1);
  const limit = Math.min(100, Math.max(1, filters.limit || 10));
  const skip = (page - 1) * limit;

  const query: Record<string, any> = {
    ownerId: new mongoose.Types.ObjectId(ownerId),
  };

  if (filters.category) {
    query.category = filters.category;
  }

  if (filters.search) {
    const searchRegex = new RegExp(filters.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

    query.$or = [
      { name: searchRegex },
      { genericName: searchRegex },
      { brand: searchRegex },
      { batchNumber: searchRegex },
      { barcode: searchRegex },
    ];
  }

  const [medicines, total] = await Promise.all([
    Medicine.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),

    Medicine.countDocuments(query),
  ]);

  return {
    medicines,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getMedicineById = async (ownerId: string, medicineId: string) => {
  if (!mongoose.Types.ObjectId.isValid(medicineId)) {
    throw new Error("Invalid medicine ID");
  }

  return Medicine.findOne({
    _id: medicineId,
    ownerId,
  });
};

export const updateMedicine = async (
  ownerId: string,
  medicineId: string,
  medicineData: Partial<MedicineInput>,
) => {
  if (!mongoose.Types.ObjectId.isValid(medicineId)) {
    throw new Error("Invalid medicine ID");
  }

  const medicine = await Medicine.findOneAndUpdate(
    { _id: medicineId, ownerId },
    { $set: medicineData },
    {
      new: true,
      runValidators: true,
    },
  );
  if (medicine)
    await notifyModuleEventSafely({
      hospitalId: String(ownerId),
      module: "MEDICINES",
      event: "UPDATE",
      recordId: String(medicine._id),
      recordNumber: medicine.batchNumber,
      senderId: ownerId,
      senderType: "HOSPITAL_USER",
      title: "Medicine Updated",
      message: `Medicine ${medicine.name} was updated.`,
      priority: "MEDIUM",
      actionUrl: `/dashboard/hospital/medicines/${medicine._id}`,
    });
  return medicine;
};

export const deleteMedicine = async (ownerId: string, medicineId: string) => {
  if (!mongoose.Types.ObjectId.isValid(medicineId)) {
    throw new Error("Invalid medicine ID");
  }

  const deleted = await Medicine.findOneAndDelete({ _id: medicineId, ownerId });
  if (deleted)
    await notifyModuleEventSafely({
      hospitalId: String(ownerId),
      module: "MEDICINES",
      event: "DELETE",
      recordId: String(deleted._id),
      recordNumber: deleted.batchNumber,
      senderId: ownerId,
      senderType: "HOSPITAL_USER",
      title: "Medicine Deleted",
      message: `Medicine ${deleted.name} was deleted.`,
      priority: "MEDIUM",
      actionUrl: "/dashboard/hospital/medicines",
    });
  return deleted;
};
