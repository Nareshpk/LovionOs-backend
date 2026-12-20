import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware";
import * as InventoryController from "./inventory.controller";

const router = Router();

// JWT token verification
router.use(requireAuth);

// CREATE
router.post("/", InventoryController.createInventory);

// GET ALL
router.get("/", InventoryController.getInventory);

// GET SINGLE
router.get("/:id", InventoryController.getInventoryById);

// UPDATE
router.put("/:id", InventoryController.updateInventory);

// DELETE
router.delete("/:id", InventoryController.deleteInventory);

export default router;
