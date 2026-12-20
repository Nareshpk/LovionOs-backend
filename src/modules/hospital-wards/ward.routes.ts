import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware";

import { createWard, getWards, getWardById, updateWard, deleteWard } from "./ward.controller";

const router = Router();

router.use(requireAuth);

// GET ALL WARDS
router.get("/", getWards);

// CREATE WARD
router.post("/", createWard);

// GET WARD BY ID
router.get("/:id", getWardById);

// UPDATE WARD
router.put("/:id", updateWard);

// DELETE / DEACTIVATE WARD
router.delete("/:id", deleteWard);

export default router;
