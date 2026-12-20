import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";

import {
  getAllStockMovements,
  getStockMovementsSummary,
  getStockMovementDetails,
  createManualStockAdjustment,
} from "./stock-movement.controller";

const router = Router();

router.use(requireAuth);

// Summary must be registered before /:id.
router.get("/summary", getStockMovementsSummary);

router.get("/", getAllStockMovements);

router.post("/adjustment", createManualStockAdjustment);

router.get("/:id", getStockMovementDetails);

export default router;
