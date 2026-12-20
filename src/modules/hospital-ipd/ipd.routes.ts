import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";

import {
  createAdmissionController,
  getAdmissionsController,
  getAdmissionByIdController,
  transferBedController,
  dischargeAdmissionController,
  getBedTransfersController,
  getIPDDashboardController,
  getAdmittedPatientsController,
} from "./ipd.controller";

const router = Router();

router.use(requireAuth);

// Dashboard
router.get("/dashboard", getIPDDashboardController);

// Admission CRUD
router.post("/", createAdmissionController);
router.get("/", getAdmissionsController);

// NEW: Admitted Patients Only
// Must be before /:id
router.get("/admitted-patients", getAdmittedPatientsController);

// Admission actions
router.get("/:id/transfers", getBedTransfersController);
router.patch("/:id/transfer-bed", transferBedController);
router.post("/:id/discharge", dischargeAdmissionController);

// Admission details - Keep this LAST
router.get("/:id", getAdmissionByIdController);

export default router;
