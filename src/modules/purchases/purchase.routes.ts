import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware";
import * as PurchaseController from "./purchase.controller";

const router = Router();

// JWT verification for all purchase APIs
router.use(requireAuth);

// CREATE
router.post("/", PurchaseController.createPurchase);

// GET ALL
router.get("/", PurchaseController.getPurchases);

// GET SINGLE
router.get("/:id", PurchaseController.getPurchaseById);

// UPDATE DRAFT
router.put("/:id", PurchaseController.updatePurchase);

// DELETE DRAFT
router.delete("/:id", PurchaseController.deletePurchase);

// RECEIVE AND ADD STOCK TO INVENTORY
router.post("/:id/receive", PurchaseController.receivePurchase);

export default router;
