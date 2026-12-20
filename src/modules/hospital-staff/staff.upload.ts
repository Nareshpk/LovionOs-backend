import multer from "multer";
import fs from "fs";
import path from "path";
import crypto from "crypto";
const directory = path.join(process.cwd(), "uploads", "staff");
fs.mkdirSync(directory, { recursive: true });
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, directory),
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${path.extname(file.originalname).toLowerCase()}`),
});
const types = new Set(["image/jpeg", "image/png", "image/webp"]);
export const staffProfileUpload = multer({
  storage, limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => types.has(file.mimetype) ? cb(null, true) : cb(new Error("Only JPG, PNG and WEBP files are allowed.")),
});
