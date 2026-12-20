import mongoose, { Types } from "mongoose";
import Sale from "./sale.model";
import Inventory from "../inventory/inventory.model";

export interface SaleItemInput {
  inventoryId: string;
  quantity: number;
  discountPercent?: number;
  taxPercent?: number;
}

export interface SaleInput {
  customerName?: string;
  customerPhone?: string;
  items: SaleItemInput[];
  paidAmount?: number;
  paymentMethod?: "cash" | "upi" | "card" | "credit";
  notes?: string;
}

export interface SaleFilters {
  page?: number;
  limit?: number;
  search?: string;
  status?: "completed" | "cancelled";
  paymentMethod?: "cash" | "upi" | "card" | "credit";
  fromDate?: string;
  toDate?: string;
}

const roundMoney = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

const createInvoiceNumber = (): string =>
  `SAL-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

const getMedicineName = (medicine: any): string => {
  if (!medicine) return "Unknown Medicine";

  return medicine.medicineName || medicine.name || medicine.productName || "Unknown Medicine";
};

const prepareSaleItems = async (
  ownerId: string,
  items: SaleItemInput[],
  session: mongoose.ClientSession,
) => {
  const preparedItems: any[] = [];

  let subtotal = 0;
  let totalDiscount = 0;
  let totalTax = 0;
  let grandTotal = 0;

  for (const item of items) {
    const inventory = (await Inventory.findOne({
      _id: item.inventoryId,
      ownerId,
    })
      .populate("medicineId")
      .session(session)) as any;

    if (!inventory) {
      throw new Error(`INVENTORY_NOT_FOUND:${item.inventoryId}`);
    }

    if (inventory.quantity < item.quantity) {
      throw new Error(`INSUFFICIENT_STOCK:${getMedicineName(inventory.medicineId)}`);
    }

    if (inventory.expiryDate && new Date(inventory.expiryDate).getTime() < Date.now()) {
      throw new Error(`EXPIRED_BATCH:${inventory.batchNumber}`);
    }

    const unitPrice = Number(inventory.sellingPrice);

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new Error(`INVALID_SELLING_PRICE:${inventory.batchNumber}`);
    }

    const discountPercent = Number(item.discountPercent || 0);
    const taxPercent = Number(item.taxPercent || 0);

    const itemSubtotal = roundMoney(unitPrice * item.quantity);

    const discountAmount = roundMoney((itemSubtotal * discountPercent) / 100);

    const taxableAmount = roundMoney(itemSubtotal - discountAmount);

    const taxAmount = roundMoney((taxableAmount * taxPercent) / 100);

    const lineTotal = roundMoney(taxableAmount + taxAmount);

    subtotal += itemSubtotal;
    totalDiscount += discountAmount;
    totalTax += taxAmount;
    grandTotal += lineTotal;

    preparedItems.push({
      inventoryId: inventory._id,
      medicineId: inventory.medicineId?._id || inventory.medicineId,
      medicineName: getMedicineName(inventory.medicineId),
      batchNumber: inventory.batchNumber,
      expiryDate: inventory.expiryDate,
      quantity: item.quantity,
      unitPrice,
      discountPercent,
      taxPercent,
      subtotal: itemSubtotal,
      discountAmount,
      taxAmount,
      lineTotal,
    });
  }

  return {
    items: preparedItems,
    subtotal: roundMoney(subtotal),
    discountAmount: roundMoney(totalDiscount),
    taxAmount: roundMoney(totalTax),
    grandTotal: roundMoney(grandTotal),
  };
};

const decreaseStock = async (ownerId: string, items: any[], session: mongoose.ClientSession) => {
  for (const item of items) {
    const updatedInventory = await Inventory.findOneAndUpdate(
      {
        _id: item.inventoryId,
        ownerId,
        quantity: { $gte: item.quantity },
      },
      {
        $inc: { quantity: -item.quantity },
      },
      {
        new: true,
        session,
      },
    );

    if (!updatedInventory) {
      throw new Error(`INSUFFICIENT_STOCK:${item.batchNumber}`);
    }
  }
};

const restoreStock = async (ownerId: string, items: any[], session: mongoose.ClientSession) => {
  for (const item of items) {
    const updatedInventory = await Inventory.findOneAndUpdate(
      {
        _id: item.inventoryId,
        ownerId,
      },
      {
        $inc: { quantity: item.quantity },
      },
      {
        new: true,
        session,
      },
    );

    if (!updatedInventory) {
      throw new Error(`INVENTORY_NOT_FOUND:${item.inventoryId}`);
    }
  }
};

// GET SALE BY ID
export const getSaleById = async (ownerId: string, saleId: string) => {
  if (!Types.ObjectId.isValid(saleId)) {
    throw new Error("INVALID_SALE_ID");
  }

  const sale = await Sale.findOne({
    _id: saleId,
    ownerId,
  });

  if (!sale) {
    throw new Error("SALE_NOT_FOUND");
  }

  return sale;
};

// CREATE SALE
export const createSale = async (ownerId: string, data: SaleInput) => {
  const session = await mongoose.startSession();

  try {
    let createdSale: any;

    await session.withTransaction(async () => {
      const calculated = await prepareSaleItems(ownerId, data.items, session);

      const paidAmount = roundMoney(Number(data.paidAmount ?? calculated.grandTotal));

      if (paidAmount > calculated.grandTotal) {
        throw new Error("PAID_AMOUNT_EXCEEDS_TOTAL");
      }

      await decreaseStock(ownerId, calculated.items, session);

      const balanceAmount = roundMoney(calculated.grandTotal - paidAmount);

      const [sale] = await Sale.create(
        [
          {
            ownerId,
            invoiceNumber: createInvoiceNumber(),
            customerName: data.customerName?.trim(),
            customerPhone: data.customerPhone?.trim(),
            ...calculated,
            paidAmount,
            balanceAmount,
            paymentMethod: data.paymentMethod || "cash",
            status: "completed",
            notes: data.notes?.trim(),
          },
        ],
        { session },
      );

      createdSale = sale;
    });

    return createdSale;
  } finally {
    await session.endSession();
  }
};

// GET ALL SALES
export const getSales = async (ownerId: string, filters: SaleFilters = {}) => {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 10));
  const skip = (page - 1) * limit;

  const query: any = { ownerId };

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.paymentMethod) {
    query.paymentMethod = filters.paymentMethod;
  }

  if (filters.search?.trim()) {
    const search = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    query.$or = [
      { invoiceNumber: { $regex: search, $options: "i" } },
      { customerName: { $regex: search, $options: "i" } },
      { customerPhone: { $regex: search, $options: "i" } },
    ];
  }

  if (filters.fromDate || filters.toDate) {
    query.createdAt = {};

    if (filters.fromDate) {
      query.createdAt.$gte = new Date(filters.fromDate);
    }

    if (filters.toDate) {
      const endDate = new Date(filters.toDate);
      endDate.setHours(23, 59, 59, 999);
      query.createdAt.$lte = endDate;
    }
  }

  const [sales, total] = await Promise.all([
    Sale.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),

    Sale.countDocuments(query),
  ]);

  return {
    sales,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// GET SALE BY ID

const getSaleByIdInternal = async (ownerId: string, saleId: string) => {
  return getSaleById(ownerId, saleId);
};

// UPDATE SALE
export const updateSale = async (ownerId: string, saleId: string, data: SaleInput) => {
  if (!Types.ObjectId.isValid(saleId)) {
    throw new Error("INVALID_SALE_ID");
  }

  const session = await mongoose.startSession();

  try {
    let updatedSale: any;

    await session.withTransaction(async () => {
      const existingSale = await Sale.findOne({
        _id: saleId,
        ownerId,
      }).session(session);

      if (!existingSale) {
        throw new Error("SALE_NOT_FOUND");
      }

      if (existingSale.status === "cancelled") {
        throw new Error("CANCELLED_SALE_CANNOT_BE_UPDATED");
      }

      // Restore old sale stock first.
      await restoreStock(ownerId, existingSale.items, session);

      // Calculate the updated sale.
      const calculated = await prepareSaleItems(ownerId, data.items, session);

      const paidAmount = roundMoney(Number(data.paidAmount ?? calculated.grandTotal));

      if (paidAmount > calculated.grandTotal) {
        throw new Error("PAID_AMOUNT_EXCEEDS_TOTAL");
      }

      // Deduct stock for updated items.
      await decreaseStock(ownerId, calculated.items, session);

      existingSale.customerName = data.customerName?.trim();
      existingSale.customerPhone = data.customerPhone?.trim();
      existingSale.items = calculated.items;
      existingSale.subtotal = calculated.subtotal;
      existingSale.discountAmount = calculated.discountAmount;
      existingSale.taxAmount = calculated.taxAmount;
      existingSale.grandTotal = calculated.grandTotal;
      existingSale.paidAmount = paidAmount;
      existingSale.balanceAmount = roundMoney(calculated.grandTotal - paidAmount);
      existingSale.paymentMethod = data.paymentMethod || "cash";
      existingSale.notes = data.notes?.trim();

      await existingSale.save({ session });

      updatedSale = existingSale;
    });

    return updatedSale;
  } finally {
    await session.endSession();
  }
};

// CANCEL SALE AND RESTORE STOCK
export const cancelSale = async (ownerId: string, saleId: string) => {
  if (!Types.ObjectId.isValid(saleId)) {
    throw new Error("INVALID_SALE_ID");
  }

  const session = await mongoose.startSession();

  try {
    let cancelledSale: any;

    await session.withTransaction(async () => {
      const sale = await Sale.findOne({
        _id: saleId,
        ownerId,
      }).session(session);

      if (!sale) {
        throw new Error("SALE_NOT_FOUND");
      }

      if (sale.status === "cancelled") {
        throw new Error("SALE_ALREADY_CANCELLED");
      }

      await restoreStock(ownerId, sale.items, session);

      sale.status = "cancelled";
      await sale.save({ session });

      cancelledSale = sale;
    });

    return cancelledSale;
  } finally {
    await session.endSession();
  }
};

// DELETE SALE
// Completed sales should normally be cancelled instead of hard-deleted.
export const deleteSale = async (ownerId: string, saleId: string) => {
  if (!Types.ObjectId.isValid(saleId)) {
    throw new Error("INVALID_SALE_ID");
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const sale = await Sale.findOne({
        _id: saleId,
        ownerId,
      }).session(session);

      if (!sale) {
        throw new Error("SALE_NOT_FOUND");
      }

      if (sale.status === "completed") {
        await restoreStock(ownerId, sale.items, session);
      }

      await Sale.deleteOne({ _id: saleId, ownerId }).session(session);
    });

    return true;
  } finally {
    await session.endSession();
  }
};
