import type { Request, Response, NextFunction } from "express";
import { createAuditLog } from "./audit-log.service";

interface AuthenticatedRequest extends Request {
  authUser?: { id?: string; name?: string; email?: string; role?: string };
}

export interface AuditLogOptions {
  module: string;
  action?: "CREATE" | "UPDATE" | "DELETE" | "VIEW" | "OTHER";
  entity?: string;
  description?: string;
}

function actionFromMethod(method: string): AuditLogOptions["action"] {
  switch (method.toUpperCase()) {
    case "POST": return "CREATE";
    case "PUT":
    case "PATCH": return "UPDATE";
    case "DELETE": return "DELETE";
    case "GET": return "VIEW";
    default: return "OTHER";
  }
}

function safeRequestBody(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) return {};
  const sensitive = new Set([
    "password", "confirmpassword", "token", "accesstoken", "refreshtoken",
    "authorization", "secret", "apikey", "otp", "pin",
  ]);
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) {
    if (sensitive.has(key.toLowerCase())) safe[key] = "[REDACTED]";
    else if (value === null || ["string", "number", "boolean"].includes(typeof value)) {
      safe[key] = typeof value === "string" ? value.slice(0, 500) : value;
    } else safe[key] = "[OMITTED]";
  }
  return safe;
}

export function auditLogMiddleware(options: AuditLogOptions) {
  return (req: Request, res: Response, next: NextFunction) => {
    const authReq = req as AuthenticatedRequest;
    if (!authReq.authUser?.id) return next();

    // Avoid recursively auditing audit-log endpoints.
    if (req.originalUrl.includes("/audit-logs")) return next();

    const startedAt = Date.now();

    res.on("finish", () => {
      const statusCode = res.statusCode;
      const succeeded = statusCode >= 200 && statusCode < 400;
      const action = options.action || actionFromMethod(req.method);
      const params = req.params as Record<string, string | undefined>;
      const entityId =
        params.id || params.staffId || params.patientId ||
        params.medicineId || params.paymentId || undefined;

      void createAuditLog({
        userId: authReq.authUser?.id,
        userName: authReq.authUser?.name,
        userEmail: authReq.authUser?.email,
        userRole: authReq.authUser?.role,
        action: action || "OTHER",
        module: options.module,
        entity: options.entity,
        entityId,
        description: options.description || `${action} operation performed in ${options.module}`,
        method: req.method,
        endpoint: req.originalUrl,
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
        status: succeeded ? "SUCCESS" : "FAILED",
        statusCode,
        metadata: {
          requestBody: safeRequestBody(req.body),
          durationMs: Date.now() - startedAt,
        },
      }).catch((error) => {
        // Logging failure must not change the API response already sent.
        console.error("Audit middleware error:", error);
      });
    });

    next();
  };
}
