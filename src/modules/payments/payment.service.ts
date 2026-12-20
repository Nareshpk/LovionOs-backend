import mongoose, { ClientSession, Types } from "mongoose";
import Payment, { PaymentMethod, PaymentType } from "./payment.model";
import Billing from "../billing/billing.model";
import Hospital from "../hospitals/hospital.model";
import { notifyModuleEventSafely } from "../notifications/notification.service";

type CreatePaymentInput = {
  billingId: string;
  amount: number;
  method: PaymentMethod;
  referenceNumber?: string;
  receivedAt?: string | Date;
  notes?: string;
};

type RefundPaymentInput = {
  amount: number;
  method?: PaymentMethod;
  referenceNumber?: string;
  receivedAt?: string | Date;
  notes?: string;
};

const httpError = (message: string, statusCode = 400) => {
  const error = new Error(message) as Error & { statusCode: number };
  error.statusCode = statusCode;
  return error;
};

const validObjectId = (id: string) =>
  Types.ObjectId.isValid(id) && new Types.ObjectId(id).toString() === id;

const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

const getHospitalId = async (ownerId: string) => {
  if (!validObjectId(ownerId)) throw httpError("Invalid authenticated user ID.", 401);
  const hospital = await Hospital.findOne({ ownerId: new Types.ObjectId(ownerId) }).select("_id");
  if (!hospital) throw httpError("Hospital not found for this user.", 404);
  return hospital._id;
};

const makeReceiptNumber = (type: PaymentType) => {
  const now = new Date();
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${type === "refund" ? "RFD" : "RCT"}-${date}-${suffix}`;
};

const assertValidAmount = (amount: number) => {
  if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
    throw httpError("Payment amount must be greater than zero.");
  }
};

const updateInvoicePaymentState = (billing: any, netPaid: number, hasRefund: boolean) => {
  const total = Number(billing.totalAmount || 0);
  billing.amountPaid = roundMoney(Math.max(netPaid, 0));
  billing.balanceDue = roundMoney(Math.max(total - billing.amountPaid, 0));

  if (hasRefund && billing.amountPaid === 0) {
    billing.paymentStatus = "refunded";
  } else if (billing.amountPaid <= 0) {
    billing.paymentStatus = "unpaid";
  } else if (billing.balanceDue <= 0) {
    billing.paymentStatus = "paid";
  } else {
    billing.paymentStatus = "partially_paid";
  }
};

const getBillingForHospital = async (
  hospitalId: Types.ObjectId,
  billingId: string,
  session?: ClientSession,
) => {
  if (!validObjectId(billingId)) throw httpError("Invalid invoice ID.");
  const query = Billing.findOne({ _id: new Types.ObjectId(billingId), hospitalId });
  if (session) query.session(session);
  const billing = await query;
  if (!billing) throw httpError("Invoice not found in this hospital.", 404);
  return billing;
};

const ensureTransactionsAvailable = () => {
  // MongoDB transactions require a replica set or a sharded cluster.
  if (mongoose.connection.readyState !== 1)
    throw httpError("Database connection is not ready.", 503);
};

export const createPayment = async (ownerId: string, input: CreatePaymentInput) => {
  const hospitalId = await getHospitalId(ownerId);
  assertValidAmount(input.amount);
  if (!validObjectId(input.billingId)) throw httpError("Invalid invoice ID.");

  const amount = roundMoney(Number(input.amount));
  const receivedAt = input.receivedAt ? new Date(input.receivedAt) : new Date();
  if (Number.isNaN(receivedAt.getTime())) throw httpError("receivedAt is invalid.");

  ensureTransactionsAvailable();
  const session = await mongoose.startSession();
  let createdPayment: any;

  try {
    await session.withTransaction(async () => {
      const billing = await getBillingForHospital(hospitalId, input.billingId, session);
      if (billing.status !== "issued") {
        throw httpError("Payments can only be collected for issued invoices.", 409);
      }
      if (amount > roundMoney(Number(billing.balanceDue))) {
        throw httpError(`Payment exceeds the outstanding balance of ${billing.balanceDue}.`, 409);
      }

      const updated = await Billing.findOneAndUpdate(
        {
          _id: billing._id,
          hospitalId,
          status: "issued",
          balanceDue: { $gte: amount },
        },
        {
          $inc: { amountPaid: amount, balanceDue: -amount },
          $set: { updatedBy: new Types.ObjectId(ownerId) },
        },
        { new: true, session },
      );
      if (!updated) throw httpError("Invoice balance changed. Refresh and try again.", 409);

      const paid = roundMoney(Number(updated.amountPaid));
      updated.balanceDue = roundMoney(Math.max(Number(updated.totalAmount) - paid, 0));
      updated.paymentStatus =
        updated.balanceDue <= 0 ? "paid" : paid > 0 ? "partially_paid" : "unpaid";
      updated.updatedBy = new Types.ObjectId(ownerId);
      await updated.save({ session });

      const [payment] = await Payment.create(
        [
          {
            hospitalId,
            billingId: billing._id,
            patientId: billing.patientId,
            receiptNumber: makeReceiptNumber("collection"),
            paymentType: "collection",
            status: "completed",
            amount,
            method: input.method,
            referenceNumber: input.referenceNumber?.trim() || undefined,
            receivedAt,
            notes: input.notes?.trim() || undefined,
            createdBy: new Types.ObjectId(ownerId),
          },
        ],
        { session },
      );
      createdPayment = payment;

      await notifyModuleEventSafely({
        hospitalId: String(hospitalId),
        module: "PAYMENTS",
        event: "PAYMENT",
        recordId: String(createdPayment._id),
        recordNumber: createdPayment.receiptNumber,
        senderId: ownerId,
        senderType: "HOSPITAL_USER",
        title: "Payment Received",
        message: `Payment receipt ${createdPayment.receiptNumber} was created.`,
        priority: "HIGH",
        actionUrl: `/dashboard/hospital/payments/${createdPayment._id}`,
        metadata: {
          billingId: String(createdPayment.billingId),
          patientId: String(createdPayment.patientId),
          amount: createdPayment.amount,
        },
      });
    });
  } finally {
    await session.endSession();
  }

  return createdPayment;
};

export const listPayments = async (
  ownerId: string,
  query: {
    page?: number;
    limit?: number;
    search?: string;
    method?: string;
    paymentType?: string;
    fromDate?: string;
    toDate?: string;
    billingId?: string;
    patientId?: string;
  },
) => {
  const hospitalId = await getHospitalId(ownerId);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
  const filter: Record<string, any> = { hospitalId, status: "completed" };

  if (query.method) filter.method = query.method;
  if (query.paymentType) filter.paymentType = query.paymentType;
  if (query.billingId) {
    if (!validObjectId(query.billingId)) throw httpError("Invalid invoice ID.");
    filter.billingId = new Types.ObjectId(query.billingId);
  }
  if (query.patientId) {
    if (!validObjectId(query.patientId)) throw httpError("Invalid patient ID.");
    filter.patientId = new Types.ObjectId(query.patientId);
  }
  if (query.fromDate || query.toDate) {
    filter.receivedAt = {};
    if (query.fromDate) {
      const from = new Date(query.fromDate);
      if (Number.isNaN(from.getTime())) throw httpError("fromDate is invalid.");
      filter.receivedAt.$gte = from;
    }
    if (query.toDate) {
      const to = new Date(query.toDate);
      if (Number.isNaN(to.getTime())) throw httpError("toDate is invalid.");
      to.setHours(23, 59, 59, 999);
      filter.receivedAt.$lte = to;
    }
  }
  if (query.search?.trim()) {
    const regex = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ receiptNumber: regex }, { referenceNumber: regex }, { notes: regex }];
  }

  const [data, total] = await Promise.all([
    Payment.find(filter)
      .populate("billingId", "invoiceNumber totalAmount amountPaid balanceDue paymentStatus")
      .populate("patientId", "uhid firstName lastName")
      .sort({ receivedAt: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Payment.countDocuments(filter),
  ]);

  return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
};

export const getPaymentById = async (ownerId: string, id: string) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!validObjectId(id)) throw httpError("Invalid payment ID.");
  const payment = await Payment.findOne({ _id: new Types.ObjectId(id), hospitalId })
    .populate(
      "billingId",
      "invoiceNumber invoiceDate totalAmount amountPaid balanceDue paymentStatus",
    )
    .populate("patientId", "uhid firstName lastName phone")
    .populate("originalPaymentId", "receiptNumber amount method receivedAt");
  if (!payment) throw httpError("Payment record not found.", 404);
  return payment;
};

export const getInvoicePayments = async (ownerId: string, invoiceId: string) => {
  const hospitalId = await getHospitalId(ownerId);
  const billing = await getBillingForHospital(hospitalId, invoiceId);
  const payments = await Payment.find({ hospitalId, billingId: billing._id, status: "completed" })
    .populate("originalPaymentId", "receiptNumber")
    .sort({ receivedAt: -1, createdAt: -1 });
  return { billing, payments };
};

export const refundPayment = async (
  ownerId: string,
  paymentId: string,
  input: RefundPaymentInput,
) => {
  const hospitalId = await getHospitalId(ownerId);
  if (!validObjectId(paymentId)) throw httpError("Invalid payment ID.");
  assertValidAmount(input.amount);
  const amount = roundMoney(Number(input.amount));
  const receivedAt = input.receivedAt ? new Date(input.receivedAt) : new Date();
  if (Number.isNaN(receivedAt.getTime())) throw httpError("receivedAt is invalid.");

  ensureTransactionsAvailable();
  const session = await mongoose.startSession();
  let refundRecord: any;

  try {
    await session.withTransaction(async () => {
      const original = await Payment.findOne({
        _id: new Types.ObjectId(paymentId),
        hospitalId,
        paymentType: "collection",
        status: "completed",
      }).session(session);
      if (!original) throw httpError("Completed collection payment not found.", 404);

      const billing = await getBillingForHospital(
        hospitalId,
        original.billingId.toString(),
        session,
      );
      if (billing.status === "cancelled")
        throw httpError("Cannot refund a payment for a cancelled invoice.", 409);

      const priorRefunds = await Payment.aggregate([
        {
          $match: {
            hospitalId,
            originalPaymentId: original._id,
            paymentType: "refund",
            status: "completed",
          },
        },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]).session(session);
      const alreadyRefunded = Number(priorRefunds[0]?.total || 0);
      const refundable = roundMoney(Number(original.amount) - alreadyRefunded);
      if (amount > refundable)
        throw httpError(`Refund exceeds the refundable amount of ${refundable}.`, 409);

      const totalRefundsForInvoice = await Payment.aggregate([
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
      const collectedForInvoice = await Payment.aggregate([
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

      const nextRefunded = roundMoney(Number(totalRefundsForInvoice[0]?.total || 0) + amount);
      const totalCollected = roundMoney(Number(collectedForInvoice[0]?.total || 0));
      const netPaid = roundMoney(totalCollected - nextRefunded);
      if (netPaid < 0)
        throw httpError("Refund exceeds the net amount collected for this invoice.", 409);

      updateInvoicePaymentState(billing, netPaid, nextRefunded > 0);
      billing.updatedBy = new Types.ObjectId(ownerId);
      await billing.save({ session });

      const [refund] = await Payment.create(
        [
          {
            hospitalId,
            billingId: billing._id,
            patientId: billing.patientId,
            receiptNumber: makeReceiptNumber("refund"),
            paymentType: "refund",
            status: "completed",
            amount,
            method: input.method || original.method,
            referenceNumber: input.referenceNumber?.trim() || undefined,
            receivedAt,
            notes: input.notes?.trim() || undefined,
            originalPaymentId: original._id,
            refundedBy: new Types.ObjectId(ownerId),
            createdBy: new Types.ObjectId(ownerId),
          },
        ],
        { session },
      );
      refundRecord = refund;
    });
  } finally {
    await session.endSession();
  }

  return refundRecord;
};

export const getPaymentSummary = async (ownerId: string, fromDate?: string, toDate?: string) => {
  const hospitalId = await getHospitalId(ownerId);
  const match: Record<string, any> = { hospitalId, status: "completed" };
  if (fromDate || toDate) {
    match.receivedAt = {};
    if (fromDate) {
      const from = new Date(fromDate);
      if (Number.isNaN(from.getTime())) throw httpError("fromDate is invalid.");
      match.receivedAt.$gte = from;
    }
    if (toDate) {
      const to = new Date(toDate);
      if (Number.isNaN(to.getTime())) throw httpError("toDate is invalid.");
      to.setHours(23, 59, 59, 999);
      match.receivedAt.$lte = to;
    }
  }

  const [summaryRows, methodRows, todayRows] = await Promise.all([
    Payment.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          collectionAmount: {
            $sum: { $cond: [{ $eq: ["$paymentType", "collection"] }, "$amount", 0] },
          },
          refundAmount: { $sum: { $cond: [{ $eq: ["$paymentType", "refund"] }, "$amount", 0] } },
          collectionCount: { $sum: { $cond: [{ $eq: ["$paymentType", "collection"] }, 1, 0] } },
          refundCount: { $sum: { $cond: [{ $eq: ["$paymentType", "refund"] }, 1, 0] } },
        },
      },
    ]),
    Payment.aggregate([
      { $match: { ...match, paymentType: "collection" } },
      { $group: { _id: "$method", amount: { $sum: "$amount" }, count: { $sum: 1 } } },
      { $sort: { amount: -1 } },
    ]),
    Payment.aggregate([
      {
        $match: {
          hospitalId,
          status: "completed",
          receivedAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
        },
      },
      {
        $group: {
          _id: null,
          collection: { $sum: { $cond: [{ $eq: ["$paymentType", "collection"] }, "$amount", 0] } },
          refunds: { $sum: { $cond: [{ $eq: ["$paymentType", "refund"] }, "$amount", 0] } },
        },
      },
    ]),
  ]);

  const row = summaryRows[0] || {
    collectionAmount: 0,
    refundAmount: 0,
    collectionCount: 0,
    refundCount: 0,
  };
  const today = todayRows[0] || { collection: 0, refunds: 0 };
  return {
    collectionAmount: roundMoney(row.collectionAmount),
    refundAmount: roundMoney(row.refundAmount),
    netCollection: roundMoney(row.collectionAmount - row.refundAmount),
    collectionCount: row.collectionCount,
    refundCount: row.refundCount,
    todayCollection: roundMoney(today.collection),
    todayRefunds: roundMoney(today.refunds),
    todayNetCollection: roundMoney(today.collection - today.refunds),
    byMethod: methodRows,
  };
};
