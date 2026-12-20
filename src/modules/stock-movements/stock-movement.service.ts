import mongoose, { Types } from "mongoose";
import StockMovement, { StockMovementType } from "./stock-movement.model";
import Inventory from "../inventory/inventory.model";
import { StockAdjustmentInput, StockMovementFilters } from "./stock-movement.validation";

const getMedicineId = (inventory: any): Types.ObjectId => {
  const medicine = inventory.medicineId;

  if (medicine && typeof medicine === "object" && medicine._id) {
    return new Types.ObjectId(medicine._id);
  }

  return new Types.ObjectId(medicine);
};

/**
 * Get stock movement history.
 */
export const getStockMovements = async (ownerId: string, filters: StockMovementFilters) => {
  const { page, limit, search, movementType, inventoryId, fromDate, toDate } = filters;

  const query: any = {
    ownerId: new Types.ObjectId(ownerId),
  };

  if (movementType) {
    query.movementType = movementType;
  }

  if (inventoryId) {
    query.inventoryId = new Types.ObjectId(inventoryId);
  }

  if (fromDate || toDate) {
    query.createdAt = {};

    if (fromDate) query.createdAt.$gte = fromDate;
    if (toDate) query.createdAt.$lte = toDate;
  }

  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

    // Search inventory batch/medicine fields and movement fields.
    const matchingInventory = await Inventory.find({
      ownerId: new Types.ObjectId(ownerId),
      $or: [{ batchNumber: regex }, { medicineName: regex }, { supplierName: regex }],
    })
      .select("_id")
      .lean();

    const inventoryIds = matchingInventory.map((item: any) => item._id);

    query.$or = [
      { referenceId: regex },
      { referenceType: regex },
      { notes: regex },
      { inventoryId: { $in: inventoryIds } },
    ];
  }

  const skip = (page - 1) * limit;

  const [movements, total] = await Promise.all([
    StockMovement.find(query)
      .populate({
        path: "inventoryId",
        select: "batchNumber expiryDate quantity medicineId",
        populate: {
          path: "medicineId",
          select: "name genericName brand category",
        },
      })
      .populate("createdBy", "username email")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    StockMovement.countDocuments(query),
  ]);

  return {
    movements,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

/**
 * Get one movement by ID.
 */
export const getStockMovementById = async (ownerId: string, movementId: string) => {
  return StockMovement.findOne({
    _id: movementId,
    ownerId,
  })
    .populate({
      path: "inventoryId",
      select: "batchNumber expiryDate quantity medicineId",
      populate: {
        path: "medicineId",
        select: "name genericName brand category",
      },
    })
    .populate("createdBy", "username email");
};

/**
 * Create manual stock adjustment.
 *
 * MongoDB transaction keeps inventory quantity and movement
 * history in sync. MongoDB must run as a replica set.
 */
export const createStockAdjustment = async (
  ownerId: string,
  userId: string | undefined,
  input: StockAdjustmentInput,
) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const inventory = await Inventory.findOne({
      _id: input.inventoryId,
      ownerId,
    }).session(session);

    if (!inventory) {
      throw new Error("INVENTORY_NOT_FOUND");
    }

    const previousStock = Number(inventory.quantity || 0);
    const quantity = Number(input.quantity);

    const isStockIn = input.movementType === "ADJUSTMENT_IN";

    const newStock = isStockIn ? previousStock + quantity : previousStock - quantity;

    if (newStock < 0) {
      throw new Error("INSUFFICIENT_STOCK");
    }

    // Conditional update protects against concurrent adjustments.
    const updatedInventory = await Inventory.findOneAndUpdate(
      {
        _id: input.inventoryId,
        ownerId,
        quantity: previousStock,
      },
      {
        $set: { quantity: newStock },
      },
      {
        new: true,
        session,
      },
    );

    if (!updatedInventory) {
      throw new Error("STOCK_CHANGED_RETRY");
    }

    const movement = new StockMovement({
      ownerId: new Types.ObjectId(ownerId),
      inventoryId: inventory._id,
      medicineId: getMedicineId(inventory),
      movementType: input.movementType,
      quantity,
      previousStock,
      newStock,
      notes: input.notes,
      createdBy: userId ? new Types.ObjectId(userId) : undefined,
    });

    await movement.save({ session });

    await session.commitTransaction();

    return {
      movement,
      inventory: updatedInventory,
    };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
};

/**
 * Stock movement summary.
 */
export const getStockMovementSummary = async (ownerId: string, fromDate?: Date, toDate?: Date) => {
  const match: any = {
    ownerId: new Types.ObjectId(ownerId),
  };

  if (fromDate || toDate) {
    match.createdAt = {};
    if (fromDate) match.createdAt.$gte = fromDate;
    if (toDate) match.createdAt.$lte = toDate;
  }

  const result = await StockMovement.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,

        totalMovements: { $sum: 1 },

        stockIn: {
          $sum: {
            $cond: [
              {
                $in: ["$movementType", ["PURCHASE", "SALE_RETURN", "ADJUSTMENT_IN"]],
              },
              "$quantity",
              0,
            ],
          },
        },

        stockOut: {
          $sum: {
            $cond: [
              {
                $in: [
                  "$movementType",
                  ["SALE", "PURCHASE_RETURN", "ADJUSTMENT_OUT", "DAMAGED", "EXPIRED"],
                ],
              },
              "$quantity",
              0,
            ],
          },
        },

        purchaseCount: {
          $sum: {
            $cond: [{ $eq: ["$movementType", "PURCHASE"] }, 1, 0],
          },
        },

        salesCount: {
          $sum: {
            $cond: [{ $eq: ["$movementType", "SALE"] }, 1, 0],
          },
        },
      },
    },
    {
      $project: {
        _id: 0,
        totalMovements: 1,
        stockIn: 1,
        stockOut: 1,
        netStockChange: { $subtract: ["$stockIn", "$stockOut"] },
        purchaseCount: 1,
        salesCount: 1,
      },
    },
  ]);

  return (
    result[0] || {
      totalMovements: 0,
      stockIn: 0,
      stockOut: 0,
      netStockChange: 0,
      purchaseCount: 0,
      salesCount: 0,
    }
  );
};
