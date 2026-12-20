import { Types } from "mongoose";
import AuditLog, { type AuditAction, type AuditStatus } from "./audit-log.model";
import Hospital from "../hospitals/hospital.model";

export interface CreateAuditLogPayload {
  userId?: string;
  userName?: string;
  userEmail?: string;
  userRole?: string;
  action: AuditAction;
  module: string;
  entity?: string;
  entityId?: string;
  description: string;
  changes?: Array<{ field: string; oldValue?: unknown; newValue?: unknown }>;
  method?: string;
  endpoint?: string;
  ipAddress?: string;
  userAgent?: string;
  status?: AuditStatus;
  statusCode?: number;
  metadata?: Record<string, unknown>;
}

const SENSITIVE_KEYS = new Set([
  "password", "confirmpassword", "token", "accesstoken", "refreshtoken",
  "authorization", "secret", "apikey", "otp", "pin",
]);

function sanitize(value: unknown, depth = 0): unknown {
  if (depth > 5) return "[MAX_DEPTH]";
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => sanitize(v, depth + 1));
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      result[key] = SENSITIVE_KEYS.has(key.toLowerCase())
        ? "[REDACTED]"
        : sanitize(item, depth + 1);
    }
    return result;
  }
  if (typeof value === "string" && value.length > 2000) return `${value.slice(0, 2000)}...`;
  return value;
}

export async function getHospitalId(ownerId: string) {
  if (!Types.ObjectId.isValid(ownerId)) throw new Error("Invalid authenticated user ID");

  // Matches the current PharmaOS Hospital ownership pattern.
  const hospital = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  }).select("_id");

  if (!hospital) throw new Error("Hospital not found for this user");
  return hospital._id;
}

export async function createAuditLog(payload: CreateAuditLogPayload) {
  if (!payload.userId || !Types.ObjectId.isValid(payload.userId)) {
    throw new Error("A valid authenticated user ID is required to create an audit log");
  }

  const hospitalId = await getHospitalId(payload.userId);

  return AuditLog.create({
    hospitalId,
    userId: new Types.ObjectId(payload.userId),
    userName: payload.userName,
    userEmail: payload.userEmail,
    userRole: payload.userRole,
    action: payload.action,
    module: payload.module,
    entity: payload.entity,
    entityId: payload.entityId,
    description: payload.description,
    changes: sanitize(payload.changes || []),
    method: payload.method,
    endpoint: payload.endpoint,
    ipAddress: payload.ipAddress,
    userAgent: payload.userAgent,
    status: payload.status || "SUCCESS",
    statusCode: payload.statusCode,
    metadata: sanitize(payload.metadata || {}),
  });
}

export interface AuditLogFilters {
  page?: number;
  limit?: number;
  search?: string;
  action?: string;
  module?: string;
  status?: string;
  userId?: string;
  startDate?: string;
  endDate?: string;
}

export async function getAuditLogs(ownerId: string, filters: AuditLogFilters) {
  const hospitalId = await getHospitalId(ownerId);
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const query: Record<string, unknown> = { hospitalId };

  if (filters.action) query.action = filters.action;
  if (filters.module) query.module = filters.module;
  if (filters.status) query.status = filters.status;

  if (filters.userId) {
    if (!Types.ObjectId.isValid(filters.userId)) throw new Error("Invalid user ID filter");
    query.userId = new Types.ObjectId(filters.userId);
  }

  if (filters.startDate || filters.endDate) {
    const createdAt: Record<string, Date> = {};
    if (filters.startDate) {
      const start = new Date(filters.startDate);
      start.setHours(0, 0, 0, 0);
      createdAt.$gte = start;
    }
    if (filters.endDate) {
      const end = new Date(filters.endDate);
      end.setHours(23, 59, 59, 999);
      createdAt.$lte = end;
    }
    query.createdAt = createdAt;
  }

  if (filters.search?.trim()) {
    const escaped = filters.search.trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    query.$or = [
      { description: regex }, { userName: regex }, { userEmail: regex },
      { entity: regex }, { entityId: regex }, { module: regex },
    ];
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(query).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    AuditLog.countDocuments(query),
  ]);

  return {
    logs,
    pagination: {
      page, limit, total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    },
  };
}

export async function getAuditLogById(ownerId: string, logId: string) {
  if (!Types.ObjectId.isValid(logId)) throw new Error("Invalid audit log ID");
  const hospitalId = await getHospitalId(ownerId);
  const log = await AuditLog.findOne({ _id: logId, hospitalId }).lean();
  if (!log) throw new Error("Audit log not found");
  return log;
}

export async function getAuditLogSummary(ownerId: string) {
  const hospitalId = await getHospitalId(ownerId);

  const [total, successful, failed, recent, actionSummary] = await Promise.all([
    AuditLog.countDocuments({ hospitalId }),
    AuditLog.countDocuments({ hospitalId, status: "SUCCESS" }),
    AuditLog.countDocuments({ hospitalId, status: "FAILED" }),
    AuditLog.find({ hospitalId })
      .sort({ createdAt: -1 }).limit(5)
      .select("action module description userName status createdAt").lean(),
    AuditLog.aggregate([
      { $match: { hospitalId } },
      { $group: { _id: "$action", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
  ]);

  return { total, successful, failed, actionSummary, recent };
}
