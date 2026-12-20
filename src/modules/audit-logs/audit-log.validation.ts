import type { AuditAction, AuditStatus } from "./audit-log.model";

const ACTIONS: AuditAction[] = [
  "CREATE", "UPDATE", "DELETE", "VIEW", "LOGIN",
  "LOGOUT", "EXPORT", "APPROVE", "REJECT", "OTHER",
];
const STATUSES: AuditStatus[] = ["SUCCESS", "FAILED"];

export interface CreateAuditLogInput {
  action: AuditAction;
  module: string;
  entity?: string;
  entityId?: string;
  description: string;
  changes?: Array<{ field: string; oldValue?: unknown; newValue?: unknown }>;
  status?: AuditStatus;
  statusCode?: number;
  metadata?: Record<string, unknown>;
}

export function validateCreateAuditLog(data: Record<string, unknown>): string | null {
  if (typeof data.action !== "string" || !ACTIONS.includes(data.action as AuditAction)) {
    return "Invalid audit action";
  }
  if (typeof data.module !== "string" || !data.module.trim() || data.module.length > 100) {
    return "Module is required and must not exceed 100 characters";
  }
  if (
    typeof data.description !== "string" ||
    !data.description.trim() ||
    data.description.length > 1000
  ) {
    return "Description is required and must not exceed 1000 characters";
  }
  if (data.status !== undefined && !STATUSES.includes(data.status as AuditStatus)) {
    return "Invalid audit status";
  }
  if (data.changes !== undefined) {
    if (!Array.isArray(data.changes) || data.changes.length > 100) {
      return "Changes must be an array containing at most 100 items";
    }
    for (const item of data.changes) {
      if (
        !item || typeof item !== "object" ||
        typeof (item as Record<string, unknown>).field !== "string" ||
        !(item as Record<string, unknown>).field
      ) return "Every change must contain a field name";
    }
  }
  if (data.metadata !== undefined && (
    !data.metadata || typeof data.metadata !== "object" || Array.isArray(data.metadata)
  )) {
    return "Metadata must be an object";
  }
  return null;
}

export function validateAuditFilters(query: Record<string, unknown>): string | null {
  if (query.action && (typeof query.action !== "string" || !ACTIONS.includes(query.action as AuditAction))) {
    return "Invalid action filter";
  }
  if (query.status && (typeof query.status !== "string" || !STATUSES.includes(query.status as AuditStatus))) {
    return "Invalid status filter";
  }
  if (query.page !== undefined && (!Number.isInteger(Number(query.page)) || Number(query.page) < 1)) {
    return "Page must be a positive integer";
  }
  if (query.limit !== undefined && (
    !Number.isInteger(Number(query.limit)) || Number(query.limit) < 1 || Number(query.limit) > 100
  )) {
    return "Limit must be an integer between 1 and 100";
  }
  for (const key of ["startDate", "endDate"]) {
    if (query[key] !== undefined && (
      typeof query[key] !== "string" || Number.isNaN(Date.parse(query[key] as string))
    )) return `Invalid ${key}`;
  }
  return null;
}
