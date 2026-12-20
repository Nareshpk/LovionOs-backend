import path from "path";

export const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");

export const UPLOAD_CONFIG = {
  maxFileSize: 10 * 1024 * 1024, // 10 MB
  maxFiles: 20,

  allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"],

  allowedExtensions: [".jpg", ".jpeg", ".png", ".webp", ".pdf"],
};

export const UPLOAD_FOLDERS = {
  DOCTORS: "doctors",
  STAFF: "staff",
  PATIENTS: "patients",
  HOSPITALS: "hospitals",
  INSURANCE: "insurance",
  REPORTS: "reports",
  GENERAL: "general",
} as const;
