import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware";

import {
  getDashboard,
  createVital,
  listVitals,
  createNote,
  listNotes,
  createMedicationAdministration,
  createBulkMedicationAdministration,
  listMedicationAdministrations,
  createIntakeOutput,
  listIntakeOutput,
  createTask,
  listTasks,
  updateTask,
  createObservation,
  listObservations,
} from "./nursing.controller";

const router = Router();

// Authentication for all nursing routes
router.use(requireAuth);

// Dashboard
router.get("/dashboard", getDashboard);

// Vital Signs
router.route("/vitals").post(createVital).get(listVitals);

// Nursing Notes
router.route("/notes").post(createNote).get(listNotes);

// Medication Administration - Bulk
router.post("/medication-administrations/bulk", createBulkMedicationAdministration);

// Medication Administration - Single
router.post("/medication-administrations", createMedicationAdministration);

// Medication Administration - List
router.get("/medication-administrations", listMedicationAdministrations);

// Intake & Output
router.route("/intake-output").post(createIntakeOutput).get(listIntakeOutput);

// Nursing Tasks
router.route("/tasks").post(createTask).get(listTasks);

router.patch("/tasks/:taskId", updateTask);

// Patient Observations
router.route("/observations").post(createObservation).get(listObservations);

export default router;
