import mongoose, { Schema, type Document, type Model } from "mongoose";

export type AuditAction =
  | "CREATE" | "UPDATE" | "DELETE" | "VIEW"
  | "LOGIN" | "LOGOUT" | "EXPORT" | "APPROVE" | "REJECT" | "OTHER";

export type AuditStatus = "SUCCESS" | "FAILED";

export interface IAuditChange {
  field: string;
  oldValue?: unknown;
  newValue?: unknown;
}

export interface IAuditLog extends Document {
  hospitalId: mongoose.Types.ObjectId;
  userId?: mongoose.Types.ObjectId;
  userName?: string;
  userEmail?: string;
  userRole?: string;
  action: AuditAction;
  module: string;
  entity?: string;
  entityId?: string;
  description: string;
  changes: IAuditChange[];
  method?: string;
  endpoint?: string;
  ipAddress?: string;
  userAgent?: string;
  status: AuditStatus;
  statusCode?: number;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const auditChangeSchema = new Schema<IAuditChange>(
  {
    field: { type: String, required: true, trim: true },
    oldValue: Schema.Types.Mixed,
    newValue: Schema.Types.Mixed,
  },
  { _id: false }
);

const auditLogSchema = new Schema<IAuditLog>(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: undefined,
      index: true,
    },
    userName: { type: String, trim: true },
    userEmail: { type: String, trim: true, lowercase: true },
    userRole: { type: String, trim: true },
    action: {
      type: String,
      enum: [
        "CREATE", "UPDATE", "DELETE", "VIEW", "LOGIN",
        "LOGOUT", "EXPORT", "APPROVE", "REJECT", "OTHER",
      ],
      required: true,
      index: true,
    },
    module: { type: String, required: true, trim: true, maxlength: 100, index: true },
    entity: { type: String, trim: true, maxlength: 150 },
    entityId: { type: String, trim: true, maxlength: 150, index: true },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    changes: { type: [auditChangeSchema], default: [] },
    method: { type: String, uppercase: true, maxlength: 12 },
    endpoint: { type: String, maxlength: 1000 },
    ipAddress: { type: String, maxlength: 100 },
    userAgent: { type: String, maxlength: 1000 },
    status: { type: String, enum: ["SUCCESS", "FAILED"], default: "SUCCESS", index: true },
    statusCode: { type: Number },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

auditLogSchema.index({ hospitalId: 1, createdAt: -1 });
auditLogSchema.index({ hospitalId: 1, module: 1, createdAt: -1 });
auditLogSchema.index({ hospitalId: 1, userId: 1, createdAt: -1 });
auditLogSchema.index({ hospitalId: 1, action: 1, createdAt: -1 });

const AuditLog: Model<IAuditLog> =
  mongoose.models.AuditLog ||
  mongoose.model<IAuditLog>("AuditLog", auditLogSchema);

export default AuditLog;
