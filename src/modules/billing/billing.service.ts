import { Types } from "mongoose";
import Billing, { BillingItemType, IBillingItem } from "./billing.model";
import Hospital from "../hospitals/hospital.model";
import HospitalPatient from "../hospital-patients/patient.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";

type BillingItemInput = {
  itemType?: BillingItemType;
  description: string;
  serviceCode?: string;
  quantity: number;
  unitPrice: number;
  discountAmount?: number;
  taxPercent?: number;
};

type CreateBillingInput = {
  patientId: string;
  doctorId?: string;
  invoiceDate?: string | Date;
  dueDate?: string | Date;
  status?: "draft" | "issued";
  items: BillingItemInput[];
  notes?: string;
  termsAndConditions?: string;
  currency?: string;
};

type UpdateBillingInput = Partial<Omit<CreateBillingInput, "patientId">>;

const httpError = (message: string, statusCode = 400) => {
  const error = new Error(message) as Error & { statusCode: number };
  error.statusCode = statusCode;
  return error;
};

const validObjectId = (id: string) =>
  Types.ObjectId.isValid(id) && new Types.ObjectId(id).toString() === id;

const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

const calculateItems = (items: BillingItemInput[]) => {
  const calculated: IBillingItem[] = items.map((item) => {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unitPrice);
    const gross = roundMoney(quantity * unitPrice);
    const discountAmount = roundMoney(Number(item.discountAmount || 0));
    if (discountAmount > gross)
      throw httpError(`Discount cannot exceed item amount: ${item.description}`);
    const taxableAmount = roundMoney(gross - discountAmount);
    const taxPercent = Number(item.taxPercent || 0);
    if (taxPercent < 0 || taxPercent > 100)
      throw httpError("Tax percentage must be between 0 and 100.");
    const taxAmount = roundMoney((taxableAmount * taxPercent) / 100);
    return {
      itemType: item.itemType || "other",
      description: item.description.trim(),
      serviceCode: item.serviceCode?.trim(),
      quantity,
      unitPrice: roundMoney(unitPrice),
      discountAmount,
      taxPercent,
      taxableAmount,
      taxAmount,
      totalAmount: roundMoney(taxableAmount + taxAmount),
    } as IBillingItem;
  });

  const subTotal = roundMoney(
    calculated.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
  );
  const discountAmount = roundMoney(calculated.reduce((sum, item) => sum + item.discountAmount, 0));
  const taxAmount = roundMoney(calculated.reduce((sum, item) => sum + item.taxAmount, 0));
  const totalAmount = roundMoney(calculated.reduce((sum, item) => sum + item.totalAmount, 0));
  return { items: calculated, subTotal, discountAmount, taxAmount, totalAmount };
};

const getHospitalId = async (ownerId: string) => {
  if (!validObjectId(ownerId)) throw httpError("Invalid authenticated user ID.", 401);
  const hospital = await Hospital.findOne({ ownerId: new Types.ObjectId(ownerId) }).select("_id");
  if (!hospital) throw httpError("Hospital not found for this user.", 404);
  return hospital._id;
};

const getPatient = async (hospitalId: Types.ObjectId, patientId: string) => {
  if (!validObjectId(patientId)) throw httpError("Invalid patient ID.");
  const patient = await HospitalPatient.findOne({
    _id: new Types.ObjectId(patientId),
    hospitalId,
  }).select("_id uhid firstName lastName phone");
  if (!patient) throw httpError("Patient not found in this hospital.", 404);
  const name = [patient.firstName, patient.lastName].filter(Boolean).join(" ").trim();
  return {
    document: patient,
    snapshot: {
      uhid: patient.uhid,
      name: name || "Patient",
      phone: patient.phone,
    },
  };
};

const makeInvoiceNumber = () => {
  const date = new Date();
  const ymd = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `INV-${ymd}-${suffix}`;
};

const updatePaymentState = (doc: any) => {
  const paid = Number(doc.amountPaid || 0);
  const total = Number(doc.totalAmount || 0);
  doc.balanceDue = roundMoney(Math.max(total - paid, 0));
  doc.paymentStatus = paid <= 0 ? "unpaid" : paid >= total ? "paid" : "partially_paid";
};

export const createBilling = async (ownerId: string, input: CreateBillingInput) => {
  const hospitalId = await getHospitalId(ownerId);
  const { snapshot } = await getPatient(hospitalId, input.patientId);
  if (input.doctorId && !validObjectId(input.doctorId)) throw httpError("Invalid doctor ID.");

  const totals = calculateItems(input.items);
  const invoiceDate = input.invoiceDate ? new Date(input.invoiceDate) : new Date();
  const dueDate = input.dueDate ? new Date(input.dueDate) : undefined;
  if (Number.isNaN(invoiceDate.getTime()) || (dueDate && Number.isNaN(dueDate.getTime()))) {
    throw httpError("Invoice date or due date is invalid.");
  }

  const billing = await Billing.create({
    hospitalId,
    patientId: new Types.ObjectId(input.patientId),
    doctorId: input.doctorId ? new Types.ObjectId(input.doctorId) : undefined,
    invoiceNumber: makeInvoiceNumber(),
    invoiceDate,
    dueDate,
    status: input.status || "issued",
    ...totals,
    amountPaid: 0,
    balanceDue: totals.totalAmount,
    paymentStatus: "unpaid",
    currency: input.currency || "INR",
    notes: input.notes,
    termsAndConditions: input.termsAndConditions,
    patientSnapshot: snapshot,
    createdBy: new Types.ObjectId(ownerId),
  });
  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "BILLING",
    event: "CREATE",
    recordId: String(billing._id),
    recordNumber: billing.invoiceNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "New Billing Invoice",
    message: `Invoice ${billing.invoiceNumber} was created.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/billing/${billing._id}`,
    assignedDoctorId: billing.doctorId ? String(billing.doctorId) : undefined,
    metadata: { patientId: String(billing.patientId), invoiceNumber: billing.invoiceNumber },
  });
  return billing;
};

export const listBillings = async (
  ownerId: string,
  query: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    paymentStatus?: string;
    patientId?: string;
    fromDate?: string;
    toDate?: string;
  },
) => {
  const hospitalId = await getHospitalId(ownerId);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
  const filter: Record<string, any> = { hospitalId };

  if (query.status) filter.status = query.status;
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
  if (query.patientId) {
    if (!validObjectId(query.patientId)) throw httpError("Invalid patient ID.");
    filter.patientId = new Types.ObjectId(query.patientId);
  }
  if (query.fromDate || query.toDate) {
    filter.invoiceDate = {};
    if (query.fromDate) filter.invoiceDate.$gte = new Date(query.fromDate);
    if (query.toDate) filter.invoiceDate.$lte = new Date(query.toDate);
  }
  if (query.search?.trim()) {
    const regex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [
      { invoiceNumber: regex },
      { "patientSnapshot.name": regex },
      { "patientSnapshot.uhid": regex },
    ];
  }

  const [data, total] = await Promise.all([
    Billing.find(filter)
      .sort({ invoiceDate: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Billing.countDocuments(filter),
  ]);
  return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

export const getBillingById = async (ownerId: string, id: string) => {
  const hospitalId = await getHospitalId(ownerId);
  const billing = await Billing.findOne({ _id: id, hospitalId });
  if (!billing) throw httpError("Billing record not found.", 404);
  return billing;
};

export const updateBilling = async (ownerId: string, id: string, input: UpdateBillingInput) => {
  const billing = await getBillingById(ownerId, id);
  if (billing.status === "cancelled") throw httpError("Cancelled invoices cannot be updated.", 409);
  if (billing.amountPaid > 0)
    throw httpError(
      "Invoices with payments cannot be edited. Create an adjustment or refund instead.",
      409,
    );

  if (input.doctorId !== undefined) {
    if (input.doctorId && !validObjectId(input.doctorId)) throw httpError("Invalid doctor ID.");
    billing.doctorId = input.doctorId ? new Types.ObjectId(input.doctorId) : undefined;
  }
  if (input.items !== undefined) {
    const totals = calculateItems(input.items);
    billing.items = totals.items as any;
    billing.subTotal = totals.subTotal;
    billing.discountAmount = totals.discountAmount;
    billing.taxAmount = totals.taxAmount;
    billing.totalAmount = totals.totalAmount;
    billing.balanceDue = totals.totalAmount;
    billing.paymentStatus = "unpaid";
  }
  if (input.invoiceDate !== undefined) billing.invoiceDate = new Date(input.invoiceDate);
  if (input.dueDate !== undefined)
    billing.dueDate = input.dueDate ? new Date(input.dueDate) : undefined;
  if (input.status !== undefined) billing.status = input.status;
  if (input.notes !== undefined) billing.notes = input.notes;
  if (input.termsAndConditions !== undefined) billing.termsAndConditions = input.termsAndConditions;
  if (input.currency !== undefined) billing.currency = input.currency.toUpperCase();
  billing.updatedBy = new Types.ObjectId(ownerId);
  await billing.save();
  await notifyModuleEventSafely({
    hospitalId: String(billing.hospitalId),
    module: "BILLING",
    event: "UPDATE",
    recordId: String(billing._id),
    recordNumber: billing.invoiceNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Billing Invoice Updated",
    message: `Invoice ${billing.invoiceNumber} was updated.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/billing/${billing._id}`,
    metadata: { patientId: String(billing.patientId), invoiceNumber: billing.invoiceNumber },
  });
  return billing;
};

export const updateBillingStatus = async (
  ownerId: string,
  id: string,
  status: "draft" | "issued" | "cancelled",
) => {
  const billing = await getBillingById(ownerId, id);
  if (status === "cancelled" && billing.amountPaid > 0) {
    throw httpError(
      "A bill with received payments cannot be cancelled. Process a refund or adjustment first.",
      409,
    );
  }
  if (billing.status === "cancelled" && status !== "cancelled") {
    throw httpError("Cancelled invoices cannot be re-opened.", 409);
  }
  billing.status = status;
  billing.updatedBy = new Types.ObjectId(ownerId);
  if (status === "cancelled") {
    billing.cancelledAt = new Date();
    billing.cancelledBy = new Types.ObjectId(ownerId);
  }
  await billing.save();
  await notifyModuleEventSafely({
    hospitalId: String(billing.hospitalId),
    module: "BILLING",
    event: status === "cancelled" ? "CANCEL" : "STATUS_CHANGE",
    recordId: String(billing._id),
    recordNumber: billing.invoiceNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: status === "cancelled" ? "Billing Invoice Cancelled" : "Billing Invoice Status Updated",
    message: `Invoice ${billing.invoiceNumber} status changed to ${status}.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/billing/${billing._id}`,
    metadata: {
      patientId: String(billing.patientId),
      invoiceNumber: billing.invoiceNumber,
      status,
    },
  });
  return billing;
};

export const deleteBilling = async (ownerId: string, id: string) => {
  const billing = await getBillingById(ownerId, id);
  if (billing.status !== "draft") throw httpError("Only draft invoices can be deleted.", 409);
  if (billing.amountPaid > 0) throw httpError("Invoices with payments cannot be deleted.", 409);
  await billing.deleteOne();
  return { message: "Billing record deleted successfully." };
};

export const getBillingSummary = async (ownerId: string) => {
  const hospitalId = await getHospitalId(ownerId);
  const [total, issued, draft, cancelled, totals] = await Promise.all([
    Billing.countDocuments({ hospitalId }),
    Billing.countDocuments({ hospitalId, status: "issued" }),
    Billing.countDocuments({ hospitalId, status: "draft" }),
    Billing.countDocuments({ hospitalId, status: "cancelled" }),
    Billing.aggregate([
      { $match: { hospitalId, status: { $ne: "cancelled" } } },
      {
        $group: {
          _id: null,
          billedAmount: { $sum: "$totalAmount" },
          collectedAmount: { $sum: "$amountPaid" },
          outstandingAmount: { $sum: "$balanceDue" },
          unpaidCount: { $sum: { $cond: [{ $eq: ["$paymentStatus", "unpaid"] }, 1, 0] } },
          partiallyPaidCount: {
            $sum: { $cond: [{ $eq: ["$paymentStatus", "partially_paid"] }, 1, 0] },
          },
          paidCount: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0] } },
        },
      },
    ]),
  ]);
  return {
    totalInvoices: total,
    issuedInvoices: issued,
    draftInvoices: draft,
    cancelledInvoices: cancelled,
    ...(totals[0] || {
      billedAmount: 0,
      collectedAmount: 0,
      outstandingAmount: 0,
      unpaidCount: 0,
      partiallyPaidCount: 0,
      paidCount: 0,
    }),
  };
};
