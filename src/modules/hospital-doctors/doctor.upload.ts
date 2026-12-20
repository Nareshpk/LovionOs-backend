import { createUploader } from "../../middleware/upload.middleware";

export const uploadDoctorFiles = createUploader({
  folder: "doctors",

  maxFileSize: 10 * 1024 * 1024,
  maxFiles: 11,

  fields: [
    {
      name: "profileImage",
      maxCount: 1,
      subFolder: "profiles",
      allowedTypes: ["image/jpeg", "image/png", "image/webp"],
    },

    {
      name: "certificates",
      maxCount: 10,
      subFolder: "certificates",
      allowedTypes: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
    },
  ],
});
