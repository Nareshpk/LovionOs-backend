import mongoose, { Schema, Types, Document, Model } from "mongoose";

export type NotificationRecipientType = "HOSPITAL_USER" | "SUPER_ADMIN";

export type NotificationSenderType = "HOSPITAL_USER" | "SUPER_ADMIN";

export type NotificationPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type NotificationStatus = "ACTIVE" | "ARCHIVED";

export interface INotification extends Document {
  hospitalId: Types.ObjectId;

  recipientId: Types.ObjectId;
  recipientType: NotificationRecipientType;

  senderId: Types.ObjectId;
  senderType: NotificationSenderType;

  roleId?: Types.ObjectId;

  title: string;
  message: string;
  type: string;

  priority: NotificationPriority;

  isRead: boolean;
  readAt?: Date | null;

  status: NotificationStatus;

  actionUrl?: string;

  metadata?: Record<string, unknown>;

  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      index: true,
    },

    recipientId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },

    recipientType: {
      type: String,
      enum: ["HOSPITAL_USER", "SUPER_ADMIN"],
      required: true,
      index: true,
    },

    senderId: {
      type: Schema.Types.ObjectId,
      required: true,
    },

    senderType: {
      type: String,
      enum: ["HOSPITAL_USER", "SUPER_ADMIN"],
      required: true,
      default: "HOSPITAL_USER",
    },

    roleId: {
      type: Schema.Types.ObjectId,
      ref: "Role",
      default: null,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },

    type: {
      type: String,
      default: "GENERAL",
      required: true,
      index: true,
    },

    priority: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH", "URGENT"],
      default: "MEDIUM",
    },

    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },

    readAt: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: ["ACTIVE", "ARCHIVED"],
      default: "ACTIVE",
      index: true,
    },

    actionUrl: {
      type: String,
      default: "",
    },

    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// Recipient notification lookup index.
notificationSchema.index({
  recipientId: 1,
  recipientType: 1,
  status: 1,
  isRead: 1,
  createdAt: -1,
});

// Hospital-wise notification lookup.
notificationSchema.index({
  hospitalId: 1,
  recipientType: 1,
  createdAt: -1,
});

const Notification: Model<INotification> =
  mongoose.models.Notification || mongoose.model<INotification>("Notification", notificationSchema);

export default Notification;
