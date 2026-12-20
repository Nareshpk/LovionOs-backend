import { SettingsSection, normalizeTimeFormat } from "./settings.model";

type Validator = (value: unknown) => boolean;

const isString = (value: unknown): value is string => typeof value === "string";

const isBoolean = (value: unknown): value is boolean => typeof value === "boolean";

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const isInteger = (value: unknown): value is number => isNumber(value) && Number.isInteger(value);

const rules: Record<SettingsSection, Record<string, Validator>> = {
  general: {
    timezone: (v) => isString(v) && v.trim().length > 0 && v.length <= 100,

    dateFormat: (v) => ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"].includes(String(v)),

    timeFormat: (v) => ["12h", "24h", "12-hour", "24-hour"].includes(String(v)),

    currency: (v) => isString(v) && /^[A-Z]{3}$/.test(v),

    language: (v) => isString(v) && v.length >= 2 && v.length <= 10,
  },

  notifications: {
    inAppEnabled: isBoolean,
    emailEnabled: isBoolean,
    smsEnabled: isBoolean,
    lowStockAlerts: isBoolean,
    expiryAlerts: isBoolean,
    billingAlerts: isBoolean,
    appointmentAlerts: isBoolean,
    newAdmissionAlerts: isBoolean,
  },

  security: {
    sessionTimeoutMinutes: (v) => isInteger(v) && v >= 5 && v <= 1440,

    passwordMinLength: (v) => isInteger(v) && v >= 8 && v <= 64,

    requireUppercase: isBoolean,
    requireNumber: isBoolean,
    requireSpecialCharacter: isBoolean,
    twoFactorEnabled: isBoolean,
    loginAlerts: isBoolean,
  },

  billing: {
    gstEnabled: isBoolean,

    defaultGstPercent: (v) => isNumber(v) && v >= 0 && v <= 100,

    invoicePrefix: (v) => isString(v) && v.length <= 20,

    nextInvoiceNumber: (v) => isInteger(v) && v >= 1,

    invoiceFooter: (v) => isString(v) && v.length <= 500,

    roundOffEnabled: isBoolean,
  },

  pharmacy: {
    expiryAlertDays: (v) => isInteger(v) && v >= 0 && v <= 3650,

    lowStockThreshold: (v) => isNumber(v) && v >= 0,

    reorderLevel: (v) => isNumber(v) && v >= 0,

    batchTrackingEnabled: isBoolean,
    allowNegativeStock: isBoolean,
    autoReorderEnabled: isBoolean,
  },

  appointments: {
    defaultDurationMinutes: (v) => isInteger(v) && v >= 5 && v <= 480,

    allowOnlineBooking: isBoolean,
    requireConfirmation: isBoolean,

    cancellationWindowHours: (v) => isInteger(v) && v >= 0 && v <= 720,

    allowRescheduling: isBoolean,
  },

  system: {
    backupFrequency: (v) => ["daily", "weekly", "monthly", "disabled"].includes(String(v)),

    dataRetentionDays: (v) => isInteger(v) && v >= 1 && v <= 36500,

    maintenanceMode: isBoolean,
  },

  userPreferences: {
    theme: (v) => ["light", "dark", "system"].includes(String(v)),

    compactSidebar: isBoolean,

    dashboardLayout: (v) => ["comfortable", "compact"].includes(String(v)),
  },
};

export function normalizeSettingsPayload(
  section: string,
  payload: Record<string, unknown>,
): Record<string, unknown> {
  const normalized = { ...payload };

  if (section === "general" && "timeFormat" in normalized) {
    normalized.timeFormat = normalizeTimeFormat(normalized.timeFormat);
  }

  return normalized;
}

export function validateSettingsSection(section: string, payload: unknown): string | null {
  if (!Object.prototype.hasOwnProperty.call(rules, section)) {
    return "Invalid settings section.";
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return "Request body must be an object.";
  }

  const fields = rules[section as SettingsSection];

  const normalizedPayload = normalizeSettingsPayload(section, payload as Record<string, unknown>);

  const entries = Object.entries(normalizedPayload);

  if (entries.length === 0) {
    return "At least one setting is required.";
  }

  for (const [key, value] of entries) {
    if (!Object.prototype.hasOwnProperty.call(fields, key)) {
      return `Field '${key}' is not allowed in ${section}.`;
    }

    if (!fields[key](value)) {
      return `Invalid value for '${key}'.`;
    }
  }

  return null;
}
