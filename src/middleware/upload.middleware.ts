import multer, { type FileFilterCallback } from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import type { Request } from "express";

import { UPLOAD_ROOT, UPLOAD_CONFIG, UPLOAD_FOLDERS } from "../config/upload.config";

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

export type UploadFolder = (typeof UPLOAD_FOLDERS)[keyof typeof UPLOAD_FOLDERS];

export interface UploadField {
  name: string;
  maxCount?: number;
  allowedTypes?: string[];
  subFolder?: string;
}

export interface UploadOptions {
  folder: UploadFolder;
  fields: UploadField[];
  maxFileSize?: number;
  maxFiles?: number;
}

// ─────────────────────────────────────────────
// File Helpers
// ─────────────────────────────────────────────

function createDirectory(directory: string): void {
  fs.mkdirSync(directory, { recursive: true });
}

function generateFileName(originalName: string): string {
  const extension = path.extname(originalName).toLowerCase();

  return `${Date.now()}-${crypto.randomUUID()}${extension}`;
}

// ─────────────────────────────────────────────
// Global Upload Factory
// ─────────────────────────────────────────────

export function createUploader(options: UploadOptions) {
  const fieldsMap = new Map(options.fields.map((field) => [field.name, field]));

  const storage = multer.diskStorage({
    destination: (_req: Request, file: Express.Multer.File, callback) => {
      const field = fieldsMap.get(file.fieldname);

      if (!field) {
        return callback(new Error(`Unexpected upload field: ${file.fieldname}`), "");
      }

      const directory = path.resolve(
        UPLOAD_ROOT,
        options.folder,
        field.subFolder || file.fieldname,
      );

      // Prevent directory traversal
      const relative = path.relative(UPLOAD_ROOT, directory);

      if (relative.startsWith("..") || path.isAbsolute(relative)) {
        return callback(new Error("Invalid upload directory."), "");
      }

      try {
        createDirectory(directory);
        callback(null, directory);
      } catch {
        callback(new Error("Unable to create upload directory."), "");
      }
    },

    filename: (_req: Request, file: Express.Multer.File, callback) => {
      callback(null, generateFileName(file.originalname));
    },
  });

  const fileFilter = (_req: Request, file: Express.Multer.File, callback: FileFilterCallback) => {
    const field = fieldsMap.get(file.fieldname);

    if (!field) {
      return callback(new Error(`Unexpected upload field: ${file.fieldname}`));
    }

    const extension = path.extname(file.originalname).toLowerCase();

    const allowedTypes = field.allowedTypes || UPLOAD_CONFIG.allowedMimeTypes;

    if (!allowedTypes.includes(file.mimetype)) {
      return callback(new Error(`Invalid file type for ${file.fieldname}.`));
    }

    if (!UPLOAD_CONFIG.allowedExtensions.includes(extension)) {
      return callback(new Error("Invalid file extension."));
    }

    callback(null, true);
  };

  const upload = multer({
    storage,
    fileFilter,

    limits: {
      fileSize: options.maxFileSize || UPLOAD_CONFIG.maxFileSize,

      files: options.maxFiles || UPLOAD_CONFIG.maxFiles,

      fields: 50,
    },
  });

  return upload.fields(
    options.fields.map((field) => ({
      name: field.name,
      maxCount: field.maxCount || 1,
    })),
  );
}

// ─────────────────────────────────────────────
// Common Uploaded File Helpers
// ─────────────────────────────────────────────

export function getUploadedFiles(req: Request): Express.Multer.File[] {
  if (!req.files) {
    return [];
  }

  if (Array.isArray(req.files)) {
    return req.files;
  }

  return Object.values(req.files).flat();
}

export function getFilesByField(req: Request, fieldName: string): Express.Multer.File[] {
  return getUploadedFiles(req).filter((file) => file.fieldname === fieldName);
}

// ─────────────────────────────────────────────
// Delete Uploaded File
// ─────────────────────────────────────────────

export async function removeUploadedFile(file?: Express.Multer.File): Promise<void> {
  if (!file) return;

  try {
    await fs.promises.unlink(file.path);
  } catch {
    // Ignore missing files and cleanup errors.
  }
}

export async function removeUploadedFiles(files: Express.Multer.File[]): Promise<void> {
  await Promise.all(files.map((file) => removeUploadedFile(file)));
}
