import mongoose from "mongoose";

import Inventory from "./inventory.model";
import Medicine from "../medicines/medicine.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";

interface InventoryFilters {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
}

const verifyMedicineOwnership = async (ownerId: string, medicineId: string) => {
  if (!mongoose.Types.ObjectId.isValid(medicineId)) {
    throw new Error("Invalid medicine ID");
  }

  const medicine = await Medicine.findOne({
    _id: medicineId,
    ownerId,
  });

  if (!medicine) {
    throw new Error("Medicine not found");
  }

  return medicine;
};

// CREATE INVENTORY
export const createInventory = async (ownerId: string, data: any) => {
  await verifyMedicineOwnership(ownerId, data.medicineId);

  const inventory = await Inventory.create({
    ...data,
    ownerId,
  });
  await notifyModuleEventSafely({
    hospitalId: String(ownerId),
    module: "STOCK",
    event: "CREATE",
    recordId: String(inventory._id),
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "New Stock Record",
    message: "A new stock record was created.",
    priority: "MEDIUM",
    actionUrl: `/dashboard/hospital/inventory/${inventory._id}`,
    metadata: { medicineId: String(inventory.medicineId), quantity: inventory.quantity },
  });

  return inventory;
};

// GET ALL INVENTORY
export const getInventory = async (ownerId: string, filters: InventoryFilters) => {
  const page = Math.max(1, filters.page || 1);
  const limit = Math.min(100, Math.max(1, filters.limit || 10));
  const skip = (page - 1) * limit;

  const query: Record<string, any> = { ownerId };

  if (filters.search?.trim()) {
    const matchingMedicines = await Medicine.find({
      ownerId,
      $or: [
        { name: { $regex: filters.search, $options: "i" } },
        { brand: { $regex: filters.search, $options: "i" } },
        { genericName: { $regex: filters.search, $options: "i" } },
      ],
    }).select("_id");

    query.$or = [
      { batchNumber: { $regex: filters.search, $options: "i" } },
      { medicineId: { $in: matchingMedicines.map((item) => item._id) } },
    ];
  }

  if (filters.status === "low-stock") {
    query.$expr = { $lte: ["$quantity", "$reorderLevel"] };
  }

  if (filters.status === "expired") {
    query.expiryDate = { $lt: new Date() };
  }

  if (filters.status === "in-stock") {
    query.$expr = { $gt: ["$quantity", "$reorderLevel"] };
    query.expiryDate = { $gte: new Date() };
  }

  const [inventory, total] = await Promise.all([
    Inventory.find(query)
      .populate("medicineId", "name brand genericName category")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    Inventory.countDocuments(query),
  ]);

  return {
    inventory,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// GET SINGLE INVENTORY
export const getInventoryById = async (ownerId: string, inventoryId: string) => {
  if (!mongoose.Types.ObjectId.isValid(inventoryId)) {
    throw new Error("Invalid inventory ID");
  }

  return Inventory.findOne({
    _id: inventoryId,
    ownerId,
  }).populate("medicineId", "name brand genericName category");
};

// UPDATE INVENTORY
export const updateInventory = async (ownerId: string, inventoryId: string, data: any) => {
  if (!mongoose.Types.ObjectId.isValid(inventoryId)) {
    throw new Error("Invalid inventory ID");
  }

  if (data.medicineId) {
    await verifyMedicineOwnership(ownerId, data.medicineId);
  }

  const updatedInventory = await Inventory.findOneAndUpdate(
    {
      _id: inventoryId,
      ownerId,
    },
    {
      $set: data,
    },
    {
      new: true,
      runValidators: true,
    },
  ).populate("medicineId", "name brand genericName category");

  if (updatedInventory) {
    await notifyModuleEventSafely({
      hospitalId: String(ownerId),
      module: "STOCK",
      event: "UPDATE",
      recordId: String(updatedInventory._id),
      senderId: ownerId,
      senderType: "HOSPITAL_USER",
      title: "Stock Updated",
      message: "A stock record was updated.",
      priority: "MEDIUM",
      actionUrl: `/dashboard/hospital/inventory/${updatedInventory._id}`,
      metadata: {
        medicineId: String(updatedInventory.medicineId),
        quantity: updatedInventory.quantity,
      },
    });
  }

  return updatedInventory;
};

// DELETE INVENTORY
export const deleteInventory = async (ownerId: string, inventoryId: string) => {
  if (!mongoose.Types.ObjectId.isValid(inventoryId)) {
    throw new Error("Invalid inventory ID");
  }

  const deletedInventory = await Inventory.findOneAndDelete({
    _id: inventoryId,
    ownerId,
  });

  if (deletedInventory) {
    await notifyModuleEventSafely({
      hospitalId: String(ownerId),
      module: "STOCK",
      event: "DELETE",
      recordId: String(deletedInventory._id),
      senderId: ownerId,
      senderType: "HOSPITAL_USER",
      title: "Stock Deleted",
      message: "A stock record was deleted.",
      priority: "MEDIUM",
      actionUrl: `/dashboard/hospital/inventory`,
      metadata: {
        medicineId: String(deletedInventory.medicineId),
      },
    });
  }

  return deletedInventory;
};
