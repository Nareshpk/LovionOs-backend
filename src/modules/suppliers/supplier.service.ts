import mongoose from "mongoose";
import Supplier from "./supplier.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";

interface SupplierFilters {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
}

interface SupplierInput {
  supplierName: string;
  contactPerson?: string;
  phone: string;
  alternatePhone?: string;
  email?: string;
  gstNumber?: string;
  drugLicenseNumber?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  openingBalance?: number;
  notes?: string;
  status?: "active" | "inactive";
}

const allowedFields = [
  "supplierName",
  "contactPerson",
  "phone",
  "alternatePhone",
  "email",
  "gstNumber",
  "drugLicenseNumber",
  "address",
  "city",
  "state",
  "pincode",
  "openingBalance",
  "notes",
  "status",
];

// CREATE SUPPLIER
export const createSupplier = async (ownerId: string, data: SupplierInput) => {
  const phone = data.phone.trim();

  const existingSupplier = await Supplier.findOne({
    ownerId,
    phone,
  });

  if (existingSupplier) {
    throw new Error("SUPPLIER_PHONE_EXISTS");
  }

  const supplier = await Supplier.create({
    ownerId,
    supplierName: data.supplierName.trim(),
    contactPerson: data.contactPerson?.trim(),
    phone,
    alternatePhone: data.alternatePhone?.trim(),
    email: data.email?.trim().toLowerCase(),
    gstNumber: data.gstNumber?.trim().toUpperCase(),
    drugLicenseNumber: data.drugLicenseNumber?.trim().toUpperCase(),
    address: data.address?.trim(),
    city: data.city?.trim(),
    state: data.state?.trim(),
    pincode: data.pincode?.trim(),
    openingBalance: Number(data.openingBalance ?? 0),
    notes: data.notes?.trim(),
    status: data.status || "active",
  });

  await notifyModuleEventSafely({
    hospitalId: String(ownerId),
    module: "SUPPLIERS",
    event: "CREATE",
    recordId: String(supplier._id),
    recordNumber: supplier.phone,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "New Supplier Added",
    message: `Supplier ${supplier.supplierName} was created.`,
    priority: "MEDIUM",
    actionUrl: `/dashboard/hospital/suppliers/${supplier._id}`,
  });

  return supplier;
};

// GET ALL SUPPLIERS
export const getSuppliers = async (ownerId: string, filters: SupplierFilters) => {
  const page = Math.max(1, filters.page || 1);
  const limit = Math.min(100, Math.max(1, filters.limit || 10));
  const skip = (page - 1) * limit;

  const query: Record<string, any> = {
    ownerId,
  };

  if (filters.search?.trim()) {
    const search = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    query.$or = [
      { supplierName: { $regex: search, $options: "i" } },
      { contactPerson: { $regex: search, $options: "i" } },
      { phone: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
      { gstNumber: { $regex: search, $options: "i" } },
      { drugLicenseNumber: { $regex: search, $options: "i" } },
      { city: { $regex: search, $options: "i" } },
    ];
  }

  if (filters.status) {
    query.status = filters.status;
  }

  const [suppliers, total] = await Promise.all([
    Supplier.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),

    Supplier.countDocuments(query),
  ]);

  return {
    suppliers,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// GET SINGLE SUPPLIER
export const getSupplierById = async (ownerId: string, supplierId: string) => {
  if (!mongoose.Types.ObjectId.isValid(supplierId)) {
    throw new Error("Invalid supplier ID");
  }

  return Supplier.findOne({
    _id: supplierId,
    ownerId,
  }).lean();
};

// UPDATE SUPPLIER
export const updateSupplier = async (
  ownerId: string,
  supplierId: string,
  data: Partial<SupplierInput>,
) => {
  if (!mongoose.Types.ObjectId.isValid(supplierId)) {
    throw new Error("Invalid supplier ID");
  }

  const supplier = await Supplier.findOne({
    _id: supplierId,
    ownerId,
  });

  if (!supplier) {
    return null;
  }

  if (data.phone !== undefined) {
    const phone = data.phone.trim();

    const existingSupplier = await Supplier.findOne({
      ownerId,
      phone,
      _id: { $ne: supplierId },
    });

    if (existingSupplier) {
      throw new Error("SUPPLIER_PHONE_EXISTS");
    }
  }

  const updates: Record<string, any> = {};

  for (const field of allowedFields) {
    if (data[field as keyof SupplierInput] !== undefined) {
      updates[field] = data[field as keyof SupplierInput];
    }
  }

  if (updates.supplierName !== undefined) {
    updates.supplierName = updates.supplierName.trim();
  }

  if (updates.phone !== undefined) {
    updates.phone = updates.phone.trim();
  }

  if (updates.contactPerson !== undefined) {
    updates.contactPerson = updates.contactPerson?.trim();
  }

  if (updates.alternatePhone !== undefined) {
    updates.alternatePhone = updates.alternatePhone?.trim();
  }

  if (updates.email !== undefined) {
    updates.email = updates.email?.trim().toLowerCase();
  }

  if (updates.gstNumber !== undefined) {
    updates.gstNumber = updates.gstNumber?.trim().toUpperCase();
  }

  if (updates.drugLicenseNumber !== undefined) {
    updates.drugLicenseNumber = updates.drugLicenseNumber?.trim().toUpperCase();
  }

  if (updates.address !== undefined) {
    updates.address = updates.address?.trim();
  }

  if (updates.city !== undefined) {
    updates.city = updates.city?.trim();
  }

  if (updates.state !== undefined) {
    updates.state = updates.state?.trim();
  }

  if (updates.pincode !== undefined) {
    updates.pincode = updates.pincode?.trim();
  }

  if (updates.notes !== undefined) {
    updates.notes = updates.notes?.trim();
  }

  if (updates.openingBalance !== undefined) {
    updates.openingBalance = Number(updates.openingBalance);
  }

  Object.assign(supplier, updates);

  await supplier.save();

  return supplier;
};

// DELETE SUPPLIER
export const deleteSupplier = async (ownerId: string, supplierId: string) => {
  if (!mongoose.Types.ObjectId.isValid(supplierId)) {
    throw new Error("Invalid supplier ID");
  }

  const supplier = await Supplier.findOneAndDelete({
    _id: supplierId,
    ownerId,
  });

  return supplier;
};
