import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";

import {
  createPrescriptionController,
  getPrescriptionsController,
  getPrescriptionByIdController,
  updatePrescriptionController,
  deletePrescriptionController,
} from "./prescription.controller";

const router = Router();

router.use(requireAuth);

// Create prescription
router.post("/", createPrescriptionController);

// Get all prescriptions with filters and pagination
router.get("/", getPrescriptionsController);

// Get prescription by ID
router.get("/:id", getPrescriptionByIdController);

// Update prescription
router.patch("/:id", updatePrescriptionController);

// Delete prescription
router.delete("/:id", deletePrescriptionController);

export default router;
