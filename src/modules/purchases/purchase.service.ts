import mongoose from "mongoose";

import Purchase from "./purchase.model";
import Medicine from "../medicines/medicine.model";
import Inventory from "../inventory/inventory.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";

interface PurchaseFilters {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  paymentStatus?: string;
}

const generatePurchaseNumber = () => {
  const timestamp = Date.now();
  const random = Math.floor(1000 + Math.random() * 9000);

  return `PUR-${timestamp}-${random}`;
};

// Verify that every medicine belongs to this user.
const getVerifiedMedicines = async (ownerId: string, items: any[]) => {
  const medicineIds = [...new Set(items.map((item) => String(item.medicineId)))];

  for (const id of medicineIds) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new Error("Invalid medicine ID");
    }
  }

  const medicines = await Medicine.find({
    _id: { $in: medicineIds },
    ownerId,
  });

  if (medicines.length !== medicineIds.length) {
    throw new Error("One or more medicines were not found");
  }

  return new Map(medicines.map((medicine) => [String(medicine._id), medicine]));
};

// Calculate all totals on the backend.
// Never trust totals sent by the frontend.
const calculatePurchaseTotals = (items: any[], discountAmount = 0) => {
  let subtotal = 0;
  let taxAmount = 0;
  let itemDiscountTotal = 0;

  const calculatedItems = items.map((item) => {
    const quantity = Number(item.quantity);
    const purchasePrice = Number(item.purchasePrice);
    const taxRate = Number(item.taxRate || 0);
    const itemDiscount = Number(item.discountAmount || 0);

    const baseAmount = quantity * purchasePrice;
    const itemTax = (baseAmount * taxRate) / 100;

    if (itemDiscount > baseAmount + itemTax) {
      throw new Error("Item discount cannot exceed its total amount");
    }

    const lineTotal = baseAmount + itemTax - itemDiscount;

    subtotal += baseAmount;
    taxAmount += itemTax;
    itemDiscountTotal += itemDiscount;

    return {
      ...item,
      quantity,
      freeQuantity: Number(item.freeQuantity || 0),
      purchasePrice,
      sellingPrice: Number(item.sellingPrice),
      mrp: Number(item.mrp),
      taxRate,
      discountAmount: itemDiscount,
      lineTotal: Number(lineTotal.toFixed(2)),
    };
  });

  const totalDiscount = itemDiscountTotal + Number(discountAmount || 0);
  const grandTotal = subtotal + taxAmount - totalDiscount;

  if (Number(discountAmount || 0) > subtotal + taxAmount - itemDiscountTotal) {
    throw new Error("Purchase discount exceeds the payable amount");
  }

  return {
    items: calculatedItems,
    subtotal: Number(subtotal.toFixed(2)),
    taxAmount: Number(taxAmount.toFixed(2)),
    discountAmount: Number(totalDiscount.toFixed(2)),
    grandTotal: Number(grandTotal.toFixed(2)),
  };
};

const getPaymentStatus = (
  paidAmount: number,
  grandTotal: number,
): "unpaid" | "partial" | "paid" => {
  if (paidAmount <= 0) return "unpaid";
  if (paidAmount >= grandTotal) return "paid";
  return "partial";
};

// CREATE PURCHASE
export const createPurchase = async (ownerId: string, data: any) => {
  const medicines = await getVerifiedMedicines(ownerId, data.items);

  const items = data.items.map((item: any) => {
    const medicine = medicines.get(String(item.medicineId))!;

    return {
      ...item,
      medicineName: medicine.name,
    };
  });

  const totals = calculatePurchaseTotals(items, data.discountAmount || 0);

  const paidAmount = Number(data.paidAmount || 0);

  if (paidAmount > totals.grandTotal) {
    throw new Error("Paid amount cannot exceed purchase total");
  }

  const purchase = await Purchase.create({
    ownerId,
    purchaseNumber: generatePurchaseNumber(),
    supplierName: data.supplierName,
    supplierInvoiceNumber: data.supplierInvoiceNumber,
    purchaseDate: data.purchaseDate,
    ...totals,
    paidAmount,
    paymentStatus: getPaymentStatus(paidAmount, totals.grandTotal),
    status: "draft",
    notes: data.notes,
  });

  await notifyModuleEventSafely({
    hospitalId: String(ownerId),
    module: "PURCHASES",
    event: "CREATE",
    recordId: String(purchase._id),
    recordNumber: purchase.purchaseNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "New Purchase Created",
    message: `Purchase ${purchase.purchaseNumber} was created.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/purchases/${purchase._id}`,
    metadata: { paymentStatus: purchase.paymentStatus, status: purchase.status },
  });

  return purchase;
};

// GET ALL PURCHASES
export const getPurchases = async (ownerId: string, filters: PurchaseFilters) => {
  const page = Math.max(1, filters.page || 1);
  const limit = Math.min(100, Math.max(1, filters.limit || 10));
  const skip = (page - 1) * limit;

  const query: Record<string, any> = { ownerId };

  if (filters.search?.trim()) {
    const search = filters.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    query.$or = [
      { purchaseNumber: { $regex: search, $options: "i" } },
      { supplierName: { $regex: search, $options: "i" } },
      { supplierInvoiceNumber: { $regex: search, $options: "i" } },
    ];
  }

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.paymentStatus) {
    query.paymentStatus = filters.paymentStatus;
  }

  const [purchases, total] = await Promise.all([
    Purchase.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),

    Purchase.countDocuments(query),
  ]);

  return {
    purchases,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// GET SINGLE PURCHASE
export const getPurchaseById = async (ownerId: string, purchaseId: string) => {
  if (!mongoose.Types.ObjectId.isValid(purchaseId)) {
    throw new Error("Invalid purchase ID");
  }

  return Purchase.findOne({
    _id: purchaseId,
    ownerId,
  }).lean();
};

// UPDATE DRAFT PURCHASE
export const updatePurchase = async (ownerId: string, purchaseId: string, data: any) => {
  if (!mongoose.Types.ObjectId.isValid(purchaseId)) {
    throw new Error("Invalid purchase ID");
  }

  const purchase = await Purchase.findOne({
    _id: purchaseId,
    ownerId,
  });

  if (!purchase) return null;

  if (purchase.status !== "draft") {
    throw new Error("Only draft purchases can be updated");
  }

  let nextItems = purchase.items.map((item: any) => item.toObject());

  if (data.items !== undefined) {
    const medicines = await getVerifiedMedicines(ownerId, data.items);

    nextItems = data.items.map((item: any) => ({
      ...item,
      medicineName: medicines.get(String(item.medicineId))!.name,
    }));
  }

  const totals = calculatePurchaseTotals(nextItems, data.discountAmount ?? purchase.discountAmount);

  const paidAmount = Number(data.paidAmount ?? purchase.paidAmount);

  if (paidAmount > totals.grandTotal) {
    throw new Error("Paid amount cannot exceed purchase total");
  }

  const updates: Record<string, any> = {
    ...totals,
    paidAmount,
    paymentStatus: getPaymentStatus(paidAmount, totals.grandTotal),
  };

  for (const field of ["supplierName", "supplierInvoiceNumber", "purchaseDate", "notes"]) {
    if (data[field] !== undefined) {
      updates[field] = data[field];
    }
  }

  const updatedPurchase = await Purchase.findOneAndUpdate(
    { _id: purchaseId, ownerId, status: "draft" },
    { $set: updates },
    { new: true, runValidators: true },
  );

  await notifyModuleEventSafely({
    hospitalId: String(ownerId),
    module: "PURCHASES",
    event: "UPDATE",
    recordId: String(updatedPurchase._id),
    recordNumber: updatedPurchase.purchaseNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Purchase Updated",
    message: `Purchase ${updatedPurchase.purchaseNumber} was updated.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/purchases/${updatedPurchase._id}`,
    metadata: { paymentStatus: updatedPurchase.paymentStatus, status: updatedPurchase.status },
  });

  return updatedPurchase;
};

// DELETE DRAFT PURCHASE
export const deletePurchase = async (ownerId: string, purchaseId: string) => {
  if (!mongoose.Types.ObjectId.isValid(purchaseId)) {
    throw new Error("Invalid purchase ID");
  }

  const purchase = await Purchase.findOne({
    _id: purchaseId,
    ownerId,
  });

  if (!purchase) return null;

  if (purchase.status !== "draft") {
    throw new Error("Only draft purchases can be deleted");
  }

  return Purchase.findOneAndDelete({
    _id: purchaseId,
    ownerId,
    status: "draft",
  });
};

// RECEIVE PURCHASE AND ADD STOCK TO INVENTORY
export const receivePurchase = async (ownerId: string, purchaseId: string) => {
  if (!mongoose.Types.ObjectId.isValid(purchaseId)) {
    throw new Error("Invalid purchase ID");
  }

  const purchase = await Purchase.findOne({
    _id: purchaseId,
    ownerId,
  });

  if (!purchase) return null;

  if (purchase.status !== "draft") {
    throw new Error("Only draft purchases can be received");
  }

  // Confirm medicine ownership again before adding stock.
  const medicines = await getVerifiedMedicines(ownerId, purchase.items as any[]);

  const inventoryRecords = purchase.items.map((item: any) => ({
    ownerId,
    medicineId: item.medicineId,
    batchNumber: item.batchNumber,
    quantity: item.quantity + item.freeQuantity,
    purchasePrice: item.purchasePrice,
    sellingPrice: item.sellingPrice,
    mrp: item.mrp,
    reorderLevel: 10,
    expiryDate: item.expiryDate,
    receivedDate: new Date(),
    supplierName: purchase.supplierName,
  }));

  // Remove any incomplete records from an earlier interrupted attempt.
  await Inventory.deleteMany({
    sourcePurchaseId: purchase._id,
    ownerId,
  });

  try {
    await Inventory.insertMany(
      inventoryRecords.map((record: any) => ({
        ...record,
        sourcePurchaseId: purchase._id,
      })),
    );

    purchase.status = "received";
    purchase.receivedAt = new Date();

    await purchase.save();

    return purchase;
  } catch (error) {
    // Compensate if receiving fails before the purchase is marked received.
    await Inventory.deleteMany({
      sourcePurchaseId: purchase._id,
      ownerId,
    });

    throw error;
  }
};
