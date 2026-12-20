import mongoose, { ClientSession, Types } from "mongoose";
import Refund, { RefundStatus } from "./refund.model";
import Payment, { PaymentMethod } from "../payments/payment.model";
import Billing from "../billing/billing.model";
import Hospital from "../hospitals/hospital.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";

type CreateRefundInput = {
  paymentId: string;
  amount: number;
  reason: string;
  method?: PaymentMethod;
  referenceNumber?: string;
  notes?: string;
};

type ListRefundQuery = {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  billingId?: string;
  patientId?: string;
  fromDate?: string;
  toDate?: string;
};

const httpError = (message: string, statusCode = 400) => {
  const error = new Error(message) as Error & { statusCode: number };
  error.statusCode = statusCode;
  return error;
};

const isValidObjectId = (value: string) =>
  Types.ObjectId.isValid(value) && new Types.ObjectId(value).toString() === value;

const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

const assertAmount = (value: unknown) => {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw httpError("Refund amount must be greater than zero.");
  }
  return roundMoney(amount);
};

const getHospitalId = async (ownerId: string) => {
  if (!isValidObjectId(ownerId)) throw httpError("Invalid authenticated user ID.", 401);
  const hospital = await Hospital.findOne({ ownerId: new Types.ObjectId(ownerId) }).select("_id");
  if (!hospital) throw httpError("Hospital not found for this user.", 404);
  return hospital._id;
};

const makeRefundNumber = () => {
  const now = new Date();
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  return `RFD-${date}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
};

const makeReceiptNumber = () => {
  const now = new Date();
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  return `RFD-${date}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
};

const ensureTransactionsAvailable = () => {
  if (mongoose.connection.readyState !== 1) {
    throw httpError("Database connection is not ready.", 503);
  }
};

const getOriginalPayment = async (
  hospitalId: Types.ObjectId,
  paymentId: string,
  session?: ClientSession,
) => {
  if (!isValidObjectId(paymentId)) throw httpError("Invalid payment ID.");
  const query = Payment.findOne({
    _id: new Types.ObjectId(paymentId),
    hospitalId,
    paymentType: "collection",
    status: "completed",
  });
  if (session) query.session(session);
  const payment = await query;
  if (!payment) throw httpError("Completed collection payment not found in this hospital.", 404);
  return payment;
};

const getBilling = async (
  hospitalId: Types.ObjectId,
  billingId: Types.ObjectId,
  session?: ClientSession,
) => {
  const query = Billing.findOne({ _id: billingId, hospitalId });
  if (session) query.session(session);
  const billing = await query;
  if (!billing) throw httpError("Invoice not found in this hospital.", 404);
  if (billing.status === "cancelled")
    throw httpError("Cannot refund a payment for a cancelled invoice.", 409);
  return billing;
};

/**
 * Refunds already written to the Payments collection are the source of truth
 * for completed refunds. Pending/approved Refund documents reserve additional
 * amounts until they are completed, rejected or cancelled.
 */
const getRefundAmounts = async (
  hospitalId: Types.ObjectId,
  originalPaymentId: Types.ObjectId,
  session?: ClientSession,
  excludeRefundId?: Types.ObjectId,
) => {
  const paymentRefundQuery = Payment.aggregate([
    {
      $match: {
        hospitalId,
        originalPaymentId,
        paymentType: "refund",
        status: "completed",
      },
    },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);
  const reservationMatch: Record<string, unknown> = {
    hospitalId,
    originalPaymentId,
    status: { $in: ["pending", "approved"] },
  };
  if (excludeRefundId) reservationMatch._id = { $ne: excludeRefundId };
  const reservationQuery = Refund.aggregate([
    { $match: reservationMatch },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);
  if (session) {
    paymentRefundQuery.session(session);
    reservationQuery.session(session);
  }
  const [paymentRows, reservationRows] = await Promise.all([paymentRefundQuery, reservationQuery]);
  return {
    completed: roundMoney(Number(paymentRows[0]?.total || 0)),
    reserved: roundMoney(Number(reservationRows[0]?.total || 0)),
  };
};

const assertRefundAvailable = async (
  hospitalId: Types.ObjectId,
  original: Awaited<ReturnType<typeof getOriginalPayment>>,
  amount: number,
  session?: ClientSession,
  excludeRefundId?: Types.ObjectId,
) => {
  const totals = await getRefundAmounts(hospitalId, original._id, session, excludeRefundId);
  const refundable = roundMoney(Number(original.amount) - totals.completed - totals.reserved);
  if (amount > refundable) {
    throw httpError(
      `Refund exceeds the currently refundable amount of ${Math.max(0, refundable).toFixed(2)}.`,
      409,
    );
  }
  return refundable;
};

export const createRefund = async (ownerId: string, input: CreateRefundInput) => {
  const hospitalId = await getHospitalId(ownerId);
  const amount = assertAmount(input.amount);
  if (!input.reason?.trim()) throw httpError("Refund reason is required.");

  const original = await getOriginalPayment(hospitalId, input.paymentId);
  const billing = await getBilling(hospitalId, original.billingId);
  await assertRefundAvailable(hospitalId, original, amount);

  const refund = await Refund.create({
    hospitalId,
    billingId: billing._id,
    patientId: original.patientId,
    originalPaymentId: original._id,
    refundNumber: makeRefundNumber(),
    amount,
    method: input.method || original.method,
    status: "pending",
    reason: input.reason.trim(),
    referenceNumber: input.referenceNumber?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    requestedAt: new Date(),
    requestedBy: new Types.ObjectId(ownerId),
  });

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "REFUNDS",
    event: "REFUND",
    recordId: String(refund._id),
    recordNumber: refund.refundNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Refund Requested",
    message: `Refund ${refund.refundNumber} was created for ${refund.amount}.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/refunds/${refund._id}`,
    metadata: {
      patientId: String(refund.patientId),
      billingId: String(refund.billingId),
      amount: refund.amount,
    },
  });

  return refund;
};

export const listRefunds = async (ownerId: string, query: ListRefundQuery) => {
  const hospitalId = await getHospitalId(ownerId);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
  const filter: Record<string, any> = { hospitalId };

  if (query.status) {
    const allowed: RefundStatus[] = ["pending", "approved", "rejected", "completed", "cancelled"];
    if (!allowed.includes(query.status as RefundStatus)) throw httpError("Invalid refund status.");
    filter.status = query.status;
  }
  if (query.billingId) {
    if (!isValidObjectId(query.billingId)) throw httpError("Invalid invoice ID.");
    filter.billingId = new Types.ObjectId(query.billingId);
  }
  if (query.patientId) {
    if (!isValidObjectId(query.patientId)) throw httpError("Invalid patient ID.");
    filter.patientId = new Types.ObjectId(query.patientId);
  }
  if (query.fromDate || query.toDate) {
    filter.requestedAt = {};
    if (query.fromDate) {
      const from = new Date(query.fromDate);
      if (Number.isNaN(from.getTime())) throw httpError("fromDate is invalid.");
      filter.requestedAt.$gte = from;
    }
    if (query.toDate) {
      const to = new Date(query.toDate);
      if (Number.isNaN(to.getTime())) throw httpError("toDate is invalid.");
      to.setHours(23, 59, 59, 999);
      filter.requestedAt.$lte = to;
    }
  }
  if (query.search?.trim()) {
    const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [
      { refundNumber: regex },
      { reason: regex },
      { referenceNumber: regex },
      { notes: regex },
    ];
  }

  const [data, total] = await Promise.all([
    Refund.find(filter)
      .populate(
        "billingId",
        "invoiceNumber invoiceDate totalAmount amountPaid balanceDue paymentStatus",
      )
      .populate("originalPaymentId", "receiptNumber amount method receivedAt")
      .populate("paymentRefundId", "receiptNumber amount method receivedAt")
      .sort({ requestedAt: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Refund.countDocuments(filter),
  ]);

  return {
    data,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
};

export const getRefundById = async (ownerId: string, id: string) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidObjectId(id)) throw httpError("Invalid refund ID.");
  const refund = await Refund.findOne({ _id: new Types.ObjectId(id), hospitalId })
    .populate(
      "billingId",
      "invoiceNumber invoiceDate totalAmount amountPaid balanceDue paymentStatus",
    )
    .populate("originalPaymentId", "receiptNumber amount method receivedAt")
    .populate("paymentRefundId", "receiptNumber amount method receivedAt");
  if (!refund) throw httpError("Refund request not found.", 404);
  return refund;
};

export const approveRefund = async (ownerId: string, id: string) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidObjectId(id)) throw httpError("Invalid refund ID.");
  const refund = await Refund.findOne({
    _id: new Types.ObjectId(id),
    hospitalId,
    status: "pending",
  });
  if (!refund) throw httpError("Pending refund request not found.", 404);

  const original = await getOriginalPayment(hospitalId, refund.originalPaymentId.toString());
  await getBilling(hospitalId, refund.billingId);
  await assertRefundAvailable(hospitalId, original, Number(refund.amount), undefined, refund._id);

  refund.status = "approved";
  refund.approvedAt = new Date();
  refund.approvedBy = new Types.ObjectId(ownerId);
  await refund.save();

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "REFUNDS",
    event: "APPROVE",
    recordId: String(refund._id),
    recordNumber: refund.refundNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Refund Approved",
    message: `Refund ${refund.refundNumber} was approved.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/refunds/${refund._id}`,
    metadata: {
      patientId: String(refund.patientId),
      status: refund.status,
    },
  });

  return refund;
};

export const rejectRefund = async (ownerId: string, id: string, reason: string) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidObjectId(id)) throw httpError("Invalid refund ID.");
  if (!reason?.trim()) throw httpError("Rejection reason is required.");
  const refund = await Refund.findOneAndUpdate(
    { _id: new Types.ObjectId(id), hospitalId, status: "pending" },
    {
      $set: {
        status: "rejected",
        rejectionReason: reason.trim(),
        rejectedAt: new Date(),
        processedBy: new Types.ObjectId(ownerId),
      },
    },
    { new: true, runValidators: true },
  );
  if (!refund) throw httpError("Pending refund request not found.", 404);

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "REFUNDS",
    event: "REJECT",
    recordId: String(refund._id),
    recordNumber: refund.refundNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Refund Rejected",
    message: `Refund ${refund.refundNumber} was rejected.`,
    priority: "URGENT",
    actionUrl: `/dashboard/hospital/refunds/${refund._id}`,
    metadata: {
      patientId: String(refund.patientId),
      status: refund.status,
    },
  });

  return refund;
};

export const completeRefund = async (
  ownerId: string,
  id: string,
  input: { referenceNumber?: string; notes?: string },
) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidObjectId(id)) throw httpError("Invalid refund ID.");
  ensureTransactionsAvailable();

  const session = await mongoose.startSession();
  let completed: any;
  try {
    await session.withTransaction(async () => {
      const refund = await Refund.findOne({
        _id: new Types.ObjectId(id),
        hospitalId,
        status: "approved",
      }).session(session);
      if (!refund) throw httpError("Approved refund request not found.", 404);

      const original = await getOriginalPayment(
        hospitalId,
        refund.originalPaymentId.toString(),
        session,
      );
      const billing = await getBilling(hospitalId, refund.billingId, session);
      await assertRefundAvailable(hospitalId, original, Number(refund.amount), session, refund._id);

      const priorInvoiceRefunds = await Payment.aggregate([
        {
          $match: {
            hospitalId,
            billingId: billing._id,
            paymentType: "refund",
            status: "completed",
          },
        },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]).session(session);
      const invoiceCollections = await Payment.aggregate([
        {
          $match: {
            hospitalId,
            billingId: billing._id,
            paymentType: "collection",
            status: "completed",
          },
        },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]).session(session);

      const totalRefunded = roundMoney(
        Number(priorInvoiceRefunds[0]?.total || 0) + Number(refund.amount),
      );
      const totalCollected = roundMoney(Number(invoiceCollections[0]?.total || 0));
      const netPaid = roundMoney(totalCollected - totalRefunded);
      if (netPaid < 0)
        throw httpError("Refund exceeds the net amount collected for this invoice.", 409);

      const [paymentRefund] = await Payment.create(
        [
          {
            hospitalId,
            billingId: billing._id,
            patientId: billing.patientId,
            receiptNumber: makeReceiptNumber(),
            paymentType: "refund",
            status: "completed",
            amount: refund.amount,
            method: refund.method || original.method,
            referenceNumber: input.referenceNumber?.trim() || refund.referenceNumber || undefined,
            receivedAt: new Date(),
            notes: input.notes?.trim() || refund.notes || refund.reason,
            originalPaymentId: original._id,
            refundedBy: new Types.ObjectId(ownerId),
            createdBy: new Types.ObjectId(ownerId),
            updatedBy: new Types.ObjectId(ownerId),
          },
        ],
        { session },
      );

      billing.amountPaid = Math.max(0, netPaid);
      billing.balanceDue = roundMoney(
        Math.max(Number(billing.totalAmount) - billing.amountPaid, 0),
      );
      if (totalRefunded > 0 && billing.amountPaid === 0) {
        billing.paymentStatus = "refunded";
      } else if (billing.amountPaid <= 0) {
        billing.paymentStatus = "unpaid";
      } else if (billing.balanceDue <= 0) {
        billing.paymentStatus = "paid";
      } else {
        billing.paymentStatus = "partially_paid";
      }
      billing.updatedBy = new Types.ObjectId(ownerId);
      await billing.save({ session });

      refund.status = "completed";
      refund.paymentRefundId = paymentRefund._id;
      refund.completedAt = new Date();
      refund.processedBy = new Types.ObjectId(ownerId);
      if (input.referenceNumber !== undefined)
        refund.referenceNumber = input.referenceNumber.trim();
      if (input.notes !== undefined) refund.notes = input.notes.trim();
      await refund.save({ session });
      completed = refund;
    });
  } finally {
    await session.endSession();
  }

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "REFUNDS",
    event: "COMPLETE",
    recordId: String(completed._id),
    recordNumber: completed.refundNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Refund Completed",
    message: `Refund ${completed.refundNumber} was completed.`,
    priority: "HIGH",
    actionUrl: `/dashboard/hospital/refunds/${completed._id}`,
    metadata: {
      patientId: String(completed.patientId),
      status: completed.status,
      amount: completed.amount,
    },
  });

  return completed;
};

export const cancelRefund = async (ownerId: string, id: string) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!isValidObjectId(id)) throw httpError("Invalid refund ID.");
  const refund = await Refund.findOneAndUpdate(
    { _id: new Types.ObjectId(id), hospitalId, status: { $in: ["pending", "approved"] } },
    {
      $set: {
        status: "cancelled",
        cancelledAt: new Date(),
        processedBy: new Types.ObjectId(ownerId),
      },
    },
    { new: true, runValidators: true },
  );
  if (!refund) throw httpError("Pending or approved refund request not found.", 404);

  await notifyModuleEventSafely({
    hospitalId: String(hospitalId),
    module: "REFUNDS",
    event: "CANCEL",
    recordId: String(refund._id),
    recordNumber: refund.refundNumber,
    senderId: ownerId,
    senderType: "HOSPITAL_USER",
    title: "Refund Cancelled",
    message: `Refund ${refund.refundNumber} was cancelled.`,
    priority: "MEDIUM",
    actionUrl: `/dashboard/hospital/refunds/${refund._id}`,
    metadata: {
      patientId: String(refund.patientId),
      status: refund.status,
    },
  });

  return refund;
};

export const getRefundSummary = async (ownerId: string, fromDate?: string, toDate?: string) => {
  const hospitalId = await getHospitalId(ownerId);
  const match: Record<string, any> = { hospitalId };
  if (fromDate || toDate) {
    match.requestedAt = {};
    if (fromDate) {
      const from = new Date(fromDate);
      if (Number.isNaN(from.getTime())) throw httpError("fromDate is invalid.");
      match.requestedAt.$gte = from;
    }
    if (toDate) {
      const to = new Date(toDate);
      if (Number.isNaN(to.getTime())) throw httpError("toDate is invalid.");
      to.setHours(23, 59, 59, 999);
      match.requestedAt.$lte = to;
    }
  }

  const [rows, statusRows] = await Promise.all([
    Refund.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: 1 },
          totalRequestedAmount: { $sum: "$amount" },
          pendingCount: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
          approvedCount: { $sum: { $cond: [{ $eq: ["$status", "approved"] }, 1, 0] } },
          completedCount: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
          rejectedCount: { $sum: { $cond: [{ $eq: ["$status", "rejected"] }, 1, 0] } },
          cancelledCount: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] } },
          completedAmount: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, "$amount", 0] } },
          pendingAmount: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, "$amount", 0] } },
          approvedAmount: { $sum: { $cond: [{ $eq: ["$status", "approved"] }, "$amount", 0] } },
        },
      },
    ]),
    Refund.aggregate([
      { $match: match },
      { $group: { _id: "$status", count: { $sum: 1 }, amount: { $sum: "$amount" } } },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const row = rows[0] || {};
  return {
    totalRequests: Number(row.totalRequests || 0),
    totalRequestedAmount: roundMoney(Number(row.totalRequestedAmount || 0)),
    pendingCount: Number(row.pendingCount || 0),
    approvedCount: Number(row.approvedCount || 0),
    completedCount: Number(row.completedCount || 0),
    rejectedCount: Number(row.rejectedCount || 0),
    cancelledCount: Number(row.cancelledCount || 0),
    completedAmount: roundMoney(Number(row.completedAmount || 0)),
    pendingAmount: roundMoney(Number(row.pendingAmount || 0)),
    approvedAmount: roundMoney(Number(row.approvedAmount || 0)),
    byStatus: statusRows,
  };
};
