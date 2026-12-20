import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import { createPatient, getPatients, getPatientById, updatePatient, deactivatePatient } from "./patient.controller";

const router = Router();
router.use(requireAuth);

router.get("/", getPatients);
router.post("/", createPatient);
router.get("/:id", getPatientById);
router.put("/:id", updatePatient);
router.delete("/:id", deactivatePatient);

export default router;
