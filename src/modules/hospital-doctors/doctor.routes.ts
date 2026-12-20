import { Router } from "express";

import {
  createDoctor,
  getDoctors,
  getDoctorById,
  updateDoctor,
  deleteDoctor,
} from "./doctor.controller";

import { uploadDoctorFiles } from "./doctor.upload";
import { requireAuth } from "../../middleware/auth.middleware";

const router = Router();

router.use(requireAuth);

router.post("/", uploadDoctorFiles, createDoctor);
router.get("/", getDoctors);
router.get("/:id", getDoctorById);
router.put("/:id", uploadDoctorFiles, updateDoctor);
router.delete("/:id", deleteDoctor);

export default router;
