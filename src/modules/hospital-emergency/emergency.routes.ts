import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware";

import {
  createEmergency,
  updateEmergencyRecord,
  getEmergencies,
  getEmergencyDashboard,
  getEmergencyById,
  updateTriage,
  assignDoctor,
  addVitals,
  addTreatment,
  allocateBed,
  dischargeEmergency,
} from "./emergency.controller";

const router = Router();

// Authentication for all Emergency routes
router.use(requireAuth);

// Dashboard
router.get("/dashboard", getEmergencyDashboard);

// Create
router.post("/", createEmergency);

// List
router.get("/", getEmergencies);

// Update operations
router.patch("/:id/triage", updateTriage);
router.patch("/:id/assign-doctor", assignDoctor);
router.post("/:id/vitals", addVitals);
router.post("/:id/treatments", addTreatment);
router.post("/:id/allocate-bed", allocateBed);
router.post("/:id/discharge", dischargeEmergency);

// Single record
router.get("/:id", getEmergencyById);
router.put("/:id", updateEmergencyRecord);

export default router;
