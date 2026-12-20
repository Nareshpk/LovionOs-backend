import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware";

import {
  getSettingsController,
  resetSettingsController,
  updateSettingsController,
} from "./settings.controller";

const router = Router();

// All settings routes require authentication.
router.use(requireAuth);

// Get all settings.
router.get("/", getSettingsController);

// Update one settings section.
router.put("/:section", updateSettingsController);

// Reset all settings to defaults.
router.post("/reset", resetSettingsController);

export default router;
