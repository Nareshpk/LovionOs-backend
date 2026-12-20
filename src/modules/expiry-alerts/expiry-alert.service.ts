import { Types } from "mongoose";
import Inventory from "../inventory/inventory.model";
import ExpiryAlert, { ExpiryAlertLevel, ExpiryAlertStatus } from "./expiry-alert.model";
import Medicine from "../medicines/medicine.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";

export interface ExpiryAlertInput {
  inventoryId: string;
  notes?: string;
  reminderDate?: Date | string | null;
}

export interface ExpiryAlertUpdateInput {
  status?: ExpiryAlertStatus;
  notes?: string;
  reminderDate?: Date | string | null;
}

export interface ExpiryAlertFilters {
  page?: number;
  limit?: number;
  search?: string;
  status?: ExpiryAlertStatus;
  alertLevel?: ExpiryAlertLevel;
  fromDate?: string;
  toDate?: string;
}

const getDaysRemaining = (expiryDate: Date): number => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const expiry = new Date(expiryDate);
  expiry.setHours(0, 0, 0, 0);

  return Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
};

const getAlertLevel = (daysRemaining: number): ExpiryAlertLevel | null => {
  if (daysRemaining < 0) return "expired";
  if (daysRemaining <= 7) return "critical";
  if (daysRemaining <= 30) return "warning";
  if (daysRemaining <= 90) return "upcoming";

  return null;
};

const getInventoryMedicineName = async (inventory: any): Promise<string> => {
  try {
    const medicineId = inventory.medicineId;

    // Fetch medicine using ID
    if (medicineId) {
      const medicine = await Medicine.findById(medicineId);

      if (medicine) {
        return medicine.name || "Unknown Medicine";
      }
    }

    return inventory.medicineName || "Unknown Medicine";
  } catch (error) {
    console.error("Medicine lookup failed:", error);
    return inventory.medicineName || "Unknown Medicine";
  }
};

const getInventoryForOwner = async (ownerId: string, inventoryId: string) => {
  if (!Types.ObjectId.isValid(inventoryId)) {
    throw new Error("INVALID_INVENTORY_ID");
  }

  const inventory = await Inventory.findOne({
    _id: inventoryId,
    ownerId,
  });

  if (!inventory) {
    throw new Error("INVENTORY_NOT_FOUND");
  }

  return inventory as any;
};

// CREATE
export const createExpiryAlert = async (ownerId: string, data: ExpiryAlertInput) => {
  const inventory = await getInventoryForOwner(ownerId, data.inventoryId);

  if (!inventory.expiryDate) {
    throw new Error("INVENTORY_EXPIRY_DATE_REQUIRED");
  }

  const expiryDate = new Date(inventory.expiryDate);
  const daysRemaining = getDaysRemaining(expiryDate);
  const alertLevel = getAlertLevel(daysRemaining);

  if (!alertLevel) {
    throw new Error("INVENTORY_NOT_WITHIN_ALERT_PERIOD");
  }

  // Fetch medicine name using medicineId
  const medicineName = await getInventoryMedicineName(inventory);

  const alert = await ExpiryAlert.create({
    ownerId,
    inventoryId: inventory._id,
    medicineName,
    batchNumber: inventory.batchNumber || "N/A",
    expiryDate,
    availableQuantity: Number(inventory.quantity || 0),
    daysRemaining,
    alertLevel,
    status: "active",
    notes: data.notes,
    reminderDate: data.reminderDate || undefined,
  });

  await notifyModuleEventSafely({
    hospitalId: String(ownerId),
    module: "EXPIRY_ALERTS",
    event: "EXPIRY_ALERT",
    recordId: String(alert._id),
    recordNumber: alert.batchNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Medicine Expiry Alert",
    message: `${medicineName} batch ${inventory.batchNumber || "N/A"} expires in ${daysRemaining} days.`,
    priority: alertLevel === "expired" || alertLevel === "critical" ? "URGENT" : "HIGH",
    actionUrl: `/dashboard/hospital/expiry-alerts/${alert._id}`,
    metadata: {
      inventoryId: String(inventory._id),
      batchNumber: inventory.batchNumber,
      daysRemaining,
      alertLevel,
    },
  });

  return alert;
};

// READ ALL
export const getExpiryAlerts = async (ownerId: string, filters: ExpiryAlertFilters) => {
  const page = Math.max(Number(filters.page) || 1, 1);
  const limit = Math.min(Math.max(Number(filters.limit) || 10, 1), 100);
  const skip = (page - 1) * limit;

  const query: Record<string, any> = { ownerId };

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.alertLevel) {
    query.alertLevel = filters.alertLevel;
  }

  if (filters.fromDate || filters.toDate) {
    query.expiryDate = {};

    if (filters.fromDate) {
      query.expiryDate.$gte = new Date(filters.fromDate);
    }

    if (filters.toDate) {
      query.expiryDate.$lte = new Date(filters.toDate);
    }
  }

  if (filters.search?.trim()) {
    const searchRegex = new RegExp(
      filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i",
    );

    query.$or = [{ medicineName: searchRegex }, { batchNumber: searchRegex }];
  }

  const [alerts, total] = await Promise.all([
    ExpiryAlert.find(query).sort({ expiryDate: 1, createdAt: -1 }).skip(skip).limit(limit).lean(),

    ExpiryAlert.countDocuments(query),
  ]);

  return {
    alerts,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// READ SINGLE
export const getExpiryAlertById = async (ownerId: string, alertId: string) => {
  if (!Types.ObjectId.isValid(alertId)) {
    throw new Error("INVALID_EXPIRY_ALERT_ID");
  }

  const alert = await ExpiryAlert.findOne({
    _id: alertId,
    ownerId,
  });

  if (!alert) {
    throw new Error("EXPIRY_ALERT_NOT_FOUND");
  }

  return alert;
};

// UPDATE
export const updateExpiryAlert = async (
  ownerId: string,
  alertId: string,
  data: ExpiryAlertUpdateInput,
) => {
  const alert = await getExpiryAlertById(ownerId, alertId);

  if (data.status !== undefined) {
    alert.status = data.status;

    if (data.status === "dismissed") {
      alert.dismissedAt = new Date();
    } else {
      alert.dismissedAt = undefined;
    }
  }

  if (data.notes !== undefined) {
    alert.notes = data.notes;
  }

  if (data.reminderDate !== undefined) {
    alert.reminderDate = data.reminderDate ? new Date(data.reminderDate) : undefined;
  }

  await alert.save();

  // Notify after update
  const inventory = await Inventory.findById(alert.inventoryId);
  const medicineName = await getInventoryMedicineName(inventory);
  const daysRemaining = getDaysRemaining(alert.expiryDate);
  const alertLevel = alert.alertLevel;

  await notifyModuleEventSafely({
    hospitalId: String(ownerId),
    module: "EXPIRY_ALERTS",
    event: "EXPIRY_ALERT",
    recordId: String(alert._id),
    recordNumber: alert.batchNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Medicine Expiry Alert",
    message: `${medicineName} batch ${inventory.batchNumber || "N/A"} expires in ${daysRemaining} days.`,
    priority: alertLevel === "expired" || alertLevel === "critical" ? "URGENT" : "HIGH",
    actionUrl: `/dashboard/hospital/expiry-alerts/${alert._id}`,
    metadata: {
      inventoryId: String(inventory._id),
      batchNumber: inventory.batchNumber,
      daysRemaining,
      alertLevel,
    },
  });

  await notifyModuleEventSafely({
    hospitalId: String(ownerId),
    module: "EXPIRY_ALERTS",
    event: "UPDATE",
    recordId: String(alert._id),
    recordNumber: alert.batchNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Expiry Alert Updated",
    message: `Expiry alert for ${alert.medicineName} was updated.`,
    priority: "MEDIUM",
    actionUrl: `/dashboard/hospital/expiry-alerts/${alert._id}`,
    metadata: {
      inventoryId: String(alert.inventoryId),
      status: alert.status,
    },
  });

  return alert;
};

// DELETE
export const deleteExpiryAlert = async (ownerId: string, alertId: string) => {
  if (!Types.ObjectId.isValid(alertId)) {
    throw new Error("INVALID_EXPIRY_ALERT_ID");
  }

  const alert = await ExpiryAlert.findOneAndDelete({
    _id: alertId,
    ownerId,
  });

  if (!alert) {
    throw new Error("EXPIRY_ALERT_NOT_FOUND");
  }

  // Notify after delete
  const inventory = await Inventory.findById(alert.inventoryId);
  const medicineName = await getInventoryMedicineName(inventory);
  const daysRemaining = getDaysRemaining(alert.expiryDate);
  const alertLevel = alert.alertLevel;

  await notifyModuleEventSafely({
    hospitalId: String(ownerId),
    module: "EXPIRY_ALERTS",
    event: "EXPIRY_ALERT",
    recordId: String(alert._id),
    recordNumber: alert.batchNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Medicine Expiry Alert",
    message: `${medicineName} batch ${inventory.batchNumber || "N/A"} expires in ${daysRemaining} days.`,
    priority: alertLevel === "expired" || alertLevel === "critical" ? "URGENT" : "HIGH",
    actionUrl: `/dashboard/hospital/expiry-alerts/${alert._id}`,
    metadata: {
      inventoryId: String(inventory._id),
      batchNumber: inventory.batchNumber,
      daysRemaining,
      alertLevel,
    },
  });

  await notifyModuleEventSafely({
    hospitalId: String(ownerId),
    module: "EXPIRY_ALERTS",
    event: "DELETE",
    recordId: String(alert._id),
    recordNumber: alert.batchNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Expiry Alert Deleted",
    message: `Expiry alert for ${alert.medicineName} was deleted.`,
    priority: "MEDIUM",
    actionUrl: "/dashboard/hospital/expiry-alerts",
    metadata: {
      inventoryId: String(alert.inventoryId),
    },
  });

  return alert;
};

// DASHBOARD SUMMARY
export const getExpiryAlertSummary = async (ownerId: string) => {
  const summary = await ExpiryAlert.aggregate([
    { $match: { ownerId: new Types.ObjectId(ownerId) } },
    {
      $group: {
        _id: null,
        totalAlerts: { $sum: 1 },
        activeAlerts: {
          $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] },
        },
        expired: {
          $sum: { $cond: [{ $eq: ["$alertLevel", "expired"] }, 1, 0] },
        },
        critical: {
          $sum: { $cond: [{ $eq: ["$alertLevel", "critical"] }, 1, 0] },
        },
        warning: {
          $sum: { $cond: [{ $eq: ["$alertLevel", "warning"] }, 1, 0] },
        },
        upcoming: {
          $sum: { $cond: [{ $eq: ["$alertLevel", "upcoming"] }, 1, 0] },
        },
      },
    },
  ]);

  return (
    summary[0] || {
      totalAlerts: 0,
      activeAlerts: 0,
      expired: 0,
      critical: 0,
      warning: 0,
      upcoming: 0,
    }
  );
};

// AUTO GENERATE / REFRESH ALERTS FROM INVENTORY
export const generateExpiryAlerts = async (ownerId: string) => {
  const inventories = await Inventory.find({
    ownerId,
    expiryDate: { $exists: true, $ne: null },
    quantity: { $gt: 0 },
  });

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const inventory of inventories as any[]) {
    const expiryDate = new Date(inventory.expiryDate);
    const daysRemaining = getDaysRemaining(expiryDate);
    const alertLevel = getAlertLevel(daysRemaining);

    if (!alertLevel) {
      skipped++;
      continue;
    }

    const existing = await ExpiryAlert.findOne({
      ownerId,
      inventoryId: inventory._id,
    });

    const alertData = {
      medicineName: getInventoryMedicineName(inventory),
      batchNumber: inventory.batchNumber || "N/A",
      expiryDate,
      availableQuantity: Number(inventory.quantity || 0),
      daysRemaining,
      alertLevel,
    };

    if (existing) {
      Object.assign(existing, alertData);
      await existing.save();
      updated++;
    } else {
      await ExpiryAlert.create({
        ownerId,
        inventoryId: inventory._id,
        ...alertData,
        status: "active",
      });
      created++;
    }
  }

  return { created, updated, skipped };
};
