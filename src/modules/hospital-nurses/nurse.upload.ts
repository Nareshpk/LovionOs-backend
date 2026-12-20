import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import type { Request } from "express";

const uploadRoot = path.resolve(process.cwd(), "uploads", "nurses");
const profileDir = path.join(uploadRoot, "profiles");
const certificateDir = path.join(uploadRoot, "certificates");

for (const dir of [profileDir, certificateDir]) {
  fs.mkdirSync(dir, { recursive: true });
}

const profileStorage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    callback(null, profileDir);
  },
  filename: (_req, file, callback) => {
    const ext = path.extname(file.originalname).toLowerCase();
    callback(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

const certificateStorage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    callback(null, certificateDir);
  },
  filename: (_req, file, callback) => {
    const ext = path.extname(file.originalname).toLowerCase();
    callback(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

const imageMimeTypes = ["image/jpeg", "image/png", "image/webp"];

const certificateMimeTypes = [...imageMimeTypes, "application/pdf"];

function profileFileFilter(
  _req: Request,
  file: Express.Multer.File,
  callback: multer.FileFilterCallback,
) {
  if (!imageMimeTypes.includes(file.mimetype)) {
    return callback(new Error("Profile image must be JPG, PNG, or WEBP."));
  }

  callback(null, true);
}

function certificateFileFilter(
  _req: Request,
  file: Express.Multer.File,
  callback: multer.FileFilterCallback,
) {
  if (!certificateMimeTypes.includes(file.mimetype)) {
    return callback(new Error("Certificate must be PDF, JPG, PNG, or WEBP."));
  }

  callback(null, true);
}

export const uploadNurseFiles = multer({
  storage: multer.diskStorage({
    destination: (req, _file, callback) => {
      const fieldName = _file.fieldname;
      callback(null, fieldName === "profileImage" ? profileDir : certificateDir);
    },
    filename: (_req, file, callback) => {
      const ext = path.extname(file.originalname).toLowerCase();
      callback(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 11,
  },
  fileFilter: (req, file, callback) => {
    if (file.fieldname === "profileImage") {
      if (!imageMimeTypes.includes(file.mimetype)) {
        return callback(new Error("Profile image must be JPG, PNG, or WEBP."));
      }
      return callback(null, true);
    }

    if (file.fieldname === "certificates") {
      if (!certificateMimeTypes.includes(file.mimetype)) {
        return callback(new Error("Certificate must be PDF, JPG, PNG, or WEBP."));
      }
      return callback(null, true);
    }

    callback(new Error(`Unexpected file field: ${file.fieldname}`));
  },
}).fields([
  { name: "profileImage", maxCount: 1 },
  { name: "certificates", maxCount: 10 },
]);

export function getNurseUploadPath(file: Express.Multer.File) {
  const relativePath = path.relative(process.cwd(), file.path).split(path.sep).join("/");

  return `/${relativePath}`;
}

export function removeNurseUploadedFiles(files: Express.Multer.File[]) {
  for (const file of files) {
    if (fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }
  }
}
