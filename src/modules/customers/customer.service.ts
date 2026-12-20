import mongoose, { Types } from "mongoose";
import Customer from "./customer.model";

export interface CustomerInput {
  customerName?: string;
  phone?: string;
  alternatePhone?: string;
  email?: string;
  gstNumber?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  openingBalance?: number;
  notes?: string;
  status?: "active" | "inactive";
}

export interface CustomerFilters {
  page?: number;
  limit?: number;
  search?: string;
  status?: "active" | "inactive";
}

const validateCustomerId = (customerId: string) => {
  if (!Types.ObjectId.isValid(customerId)) {
    throw new Error("INVALID_CUSTOMER_ID");
  }
};

// CREATE CUSTOMER
export const createCustomer = async (ownerId: string, data: CustomerInput) => {
  const customer = await Customer.create({
    ownerId,
    customerName: data.customerName?.trim(),
    phone: data.phone?.trim(),
    alternatePhone: data.alternatePhone?.trim(),
    email: data.email?.trim().toLowerCase(),
    gstNumber: data.gstNumber?.trim().toUpperCase(),
    address: data.address?.trim(),
    city: data.city?.trim(),
    state: data.state?.trim(),
    pincode: data.pincode?.trim(),
    openingBalance: Number(data.openingBalance ?? 0),
    notes: data.notes?.trim(),
    status: data.status || "active",
  });

  return customer;
};

// GET ALL CUSTOMERS
export const getCustomers = async (ownerId: string, filters: CustomerFilters = {}) => {
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 10));
  const skip = (page - 1) * limit;

  const query: any = { ownerId };

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.search?.trim()) {
    const search = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    query.$or = [
      { customerName: { $regex: search, $options: "i" } },
      { phone: { $regex: search, $options: "i" } },
      { alternatePhone: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
      { gstNumber: { $regex: search, $options: "i" } },
    ];
  }

  const [customers, total] = await Promise.all([
    Customer.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),

    Customer.countDocuments(query),
  ]);

  return {
    customers,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// GET CUSTOMER BY ID
export const getCustomerById = async (ownerId: string, customerId: string) => {
  validateCustomerId(customerId);

  const customer = await Customer.findOne({
    _id: customerId,
    ownerId,
  });

  if (!customer) {
    throw new Error("CUSTOMER_NOT_FOUND");
  }

  return customer;
};

// UPDATE CUSTOMER
export const updateCustomer = async (ownerId: string, customerId: string, data: CustomerInput) => {
  validateCustomerId(customerId);

  const customer = await Customer.findOne({
    _id: customerId,
    ownerId,
  });

  if (!customer) {
    throw new Error("CUSTOMER_NOT_FOUND");
  }

  if (data.phone && data.phone !== customer.phone) {
    const existingCustomer = await Customer.findOne({
      ownerId,
      phone: data.phone.trim(),
      _id: { $ne: customerId },
    });

    if (existingCustomer) {
      throw new Error("CUSTOMER_PHONE_EXISTS");
    }
  }

  const allowedUpdates: (keyof CustomerInput)[] = [
    "customerName",
    "phone",
    "alternatePhone",
    "email",
    "gstNumber",
    "address",
    "city",
    "state",
    "pincode",
    "openingBalance",
    "notes",
    "status",
  ];

  for (const field of allowedUpdates) {
    if (data[field] !== undefined) {
      const value = data[field];

      if (field === "email" && typeof value === "string") {
        (customer as any)[field] = value.trim().toLowerCase();
      } else if (field === "gstNumber" && typeof value === "string") {
        (customer as any)[field] = value.trim().toUpperCase();
      } else if (typeof value === "string") {
        (customer as any)[field] = value.trim();
      } else {
        (customer as any)[field] = value;
      }
    }
  }

  await customer.save();

  return customer;
};

// DELETE CUSTOMER
export const deleteCustomer = async (ownerId: string, customerId: string) => {
  validateCustomerId(customerId);

  const customer = await Customer.findOne({
    _id: customerId,
    ownerId,
  });

  if (!customer) {
    throw new Error("CUSTOMER_NOT_FOUND");
  }

  await Customer.deleteOne({
    _id: customerId,
    ownerId,
  });

  return true;
};
