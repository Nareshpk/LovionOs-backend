import mongoose, { Document, Schema } from "mongoose";

export type SettingsSection =
  | "general"
  | "notifications"
  | "security"
  | "billing"
  | "pharmacy"
  | "appointments"
  | "system"
  | "userPreferences";

export type TimeFormat = "12h" | "24h";

export interface IHospitalSettings extends Document {
  hospitalId: mongoose.Types.ObjectId;

  general: {
    timezone: string;
    dateFormat: string;
    timeFormat: TimeFormat;
    currency: string;
    language: string;
  };

  notifications: {
    inAppEnabled: boolean;
    emailEnabled: boolean;
    smsEnabled: boolean;
    lowStockAlerts: boolean;
    expiryAlerts: boolean;
    billingAlerts: boolean;
    appointmentAlerts: boolean;
    newAdmissionAlerts: boolean;
  };

  security: {
    sessionTimeoutMinutes: number;
    passwordMinLength: number;
    requireUppercase: boolean;
    requireNumber: boolean;
    requireSpecialCharacter: boolean;
    twoFactorEnabled: boolean;
    loginAlerts: boolean;
  };

  billing: {
    gstEnabled: boolean;
    defaultGstPercent: number;
    invoicePrefix: string;
    nextInvoiceNumber: number;
    invoiceFooter: string;
    roundOffEnabled: boolean;
  };

  pharmacy: {
    expiryAlertDays: number;
    lowStockThreshold: number;
    reorderLevel: number;
    batchTrackingEnabled: boolean;
    allowNegativeStock: boolean;
    autoReorderEnabled: boolean;
  };

  appointments: {
    defaultDurationMinutes: number;
    allowOnlineBooking: boolean;
    requireConfirmation: boolean;
    cancellationWindowHours: number;
    allowRescheduling: boolean;
  };

  system: {
    backupFrequency: "daily" | "weekly" | "monthly" | "disabled";
    dataRetentionDays: number;
    maintenanceMode: boolean;
  };

  userPreferences: {
    theme: "light" | "dark" | "system";
    compactSidebar: boolean;
    dashboardLayout: "comfortable" | "compact";
  };

  createdAt: Date;
  updatedAt: Date;
}

// Normalize old frontend values to canonical values.
export function normalizeTimeFormat(value: unknown): unknown {
  if (value === "12-hour") return "12h";
  if (value === "24-hour") return "24h";

  return value;
}

const settingsSchema = new Schema<IHospitalSettings>(
  {
    hospitalId: {
      type: Schema.Types.ObjectId,
      ref: "Hospital",
      required: true,
      unique: true,
      index: true,
    },

    general: {
      timezone: {
        type: String,
        default: "Asia/Kolkata",
        trim: true,
      },
      dateFormat: {
        type: String,
        enum: ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"],
        default: "DD/MM/YYYY",
      },
      timeFormat: {
        type: String,
        enum: ["12h", "24h"],
        default: "12h",
        set: normalizeTimeFormat,
      },
      currency: {
        type: String,
        default: "INR",
        uppercase: true,
        trim: true,
      },

      language: {
        type: String,
        default: "en",
        trim: true,
      },
    },

    notifications: {
      inAppEnabled: { type: Boolean, default: true },
      emailEnabled: { type: Boolean, default: false },
      smsEnabled: { type: Boolean, default: false },
      lowStockAlerts: { type: Boolean, default: true },
      expiryAlerts: { type: Boolean, default: true },
      billingAlerts: { type: Boolean, default: true },
      appointmentAlerts: { type: Boolean, default: true },
      newAdmissionAlerts: { type: Boolean, default: true },
    },

    security: {
      sessionTimeoutMinutes: {
        type: Number,
        default: 30,
        min: 5,
        max: 1440,
      },
      passwordMinLength: {
        type: Number,
        default: 8,
        min: 8,
        max: 64,
      },
      requireUppercase: { type: Boolean, default: true },
      requireNumber: { type: Boolean, default: true },
      requireSpecialCharacter: { type: Boolean, default: false },
      twoFactorEnabled: { type: Boolean, default: false },
      loginAlerts: { type: Boolean, default: true },
    },

    billing: {
      gstEnabled: { type: Boolean, default: true },
      defaultGstPercent: {
        type: Number,
        default: 0,
        min: 0,
        max: 100,
      },
      invoicePrefix: {
        type: String,
        default: "INV-",
        trim: true,
        maxlength: 20,
      },
      nextInvoiceNumber: {
        type: Number,
        default: 1,
        min: 1,
      },
      invoiceFooter: {
        type: String,
        default: "",
        maxlength: 500,
      },
      roundOffEnabled: { type: Boolean, default: true },
    },

    pharmacy: {
      expiryAlertDays: {
        type: Number,
        default: 90,
        min: 0,
        max: 3650,
      },
      lowStockThreshold: {
        type: Number,
        default: 10,
        min: 0,
      },
      reorderLevel: {
        type: Number,
        default: 10,
        min: 0,
      },
      batchTrackingEnabled: { type: Boolean, default: true },
      allowNegativeStock: { type: Boolean, default: false },
      autoReorderEnabled: { type: Boolean, default: false },
    },

    appointments: {
      defaultDurationMinutes: {
        type: Number,
        default: 30,
        min: 5,
        max: 480,
      },
      allowOnlineBooking: { type: Boolean, default: false },
      requireConfirmation: { type: Boolean, default: true },
      cancellationWindowHours: {
        type: Number,
        default: 2,
        min: 0,
        max: 720,
      },
      allowRescheduling: { type: Boolean, default: true },
    },

    system: {
      backupFrequency: {
        type: String,
        enum: ["daily", "weekly", "monthly", "disabled"],
        default: "weekly",
      },
      dataRetentionDays: {
        type: Number,
        default: 365,
        min: 1,
        max: 36500,
      },
      maintenanceMode: { type: Boolean, default: false },
    },

    userPreferences: {
      theme: {
        type: String,
        enum: ["light", "dark", "system"],
        default: "system",
      },
      compactSidebar: { type: Boolean, default: false },
      dashboardLayout: {
        type: String,
        enum: ["comfortable", "compact"],
        default: "comfortable",
      },
    },
  },
  {
    timestamps: true,
    minimize: false,
  },
);

const HospitalSettings =
  mongoose.models.HospitalSettings ||
  mongoose.model<IHospitalSettings>("HospitalSettings", settingsSchema);

export default HospitalSettings;
