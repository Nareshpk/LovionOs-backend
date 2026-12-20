import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";

import {
  createExpiryAlertHandler,
  getExpiryAlertsHandler,
  getExpiryAlertByIdHandler,
  updateExpiryAlertHandler,
  deleteExpiryAlertHandler,
  getExpiryAlertSummaryHandler,
  generateExpiryAlertsHandler,
} from "./expiry-alert.controller";

const router = Router();

router.use(requireAuth);

// Dashboard summary
router.get("/summary", getExpiryAlertSummaryHandler);

// Generate alerts from inventory batches
router.post("/generate", generateExpiryAlertsHandler);

// CRUD
router.post("/", createExpiryAlertHandler);
router.get("/", getExpiryAlertsHandler);
router.get("/:id", getExpiryAlertByIdHandler);
router.put("/:id", updateExpiryAlertHandler);
router.delete("/:id", deleteExpiryAlertHandler);

export default router;
