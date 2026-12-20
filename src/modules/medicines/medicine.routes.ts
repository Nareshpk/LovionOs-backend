import { Router } from "express";

import * as MedicineController from "./medicine.controller";
import { requireAuth } from "../../middleware/auth.middleware";

const router = Router();

// Every medicine API requires a valid JWT token.
router.use(requireAuth);

// CREATE
router.post("/", MedicineController.createMedicine);

// READ ALL
router.get("/", MedicineController.getMedicines);

// READ SINGLE
router.get("/:id", MedicineController.getMedicineById);

// UPDATE
router.put("/:id", MedicineController.updateMedicine);

// DELETE
router.delete("/:id", MedicineController.deleteMedicine);

export default router;
