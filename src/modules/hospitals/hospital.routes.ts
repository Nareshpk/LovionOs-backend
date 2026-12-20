import { Router } from "express";

import * as HospitalController from "./hospital.controller";

import { requireAuth } from "../../middleware/auth.middleware";

const router = Router();

// Every hospital API requires a valid JWT token.
router.use(requireAuth);

// CREATE
router.post("/", HospitalController.createHospital);

// READ ALL
router.get("/", HospitalController.getHospitals);

// READ SINGLE
router.get("/:id", HospitalController.getHospitalById);

// UPDATE
router.put("/:id", HospitalController.updateHospital);

// DELETE / DEACTIVATE
router.delete("/:id", HospitalController.deleteHospital);

export default router;
