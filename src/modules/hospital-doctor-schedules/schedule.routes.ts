import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware";

import {
  createBulkScheduleController,
  getSchedulesController,
  getScheduleByIdController,
  updateScheduleController,
  deactivateScheduleController,
} from "./schedule.controller";

const router = Router();

router.use(requireAuth);

// Create multiple weekday schedules in one request.
router.post("/bulk", createBulkScheduleController);

// Existing list and individual schedule routes.
router.get("/", getSchedulesController);
router.get("/:id", getScheduleByIdController);
router.put("/:id", updateScheduleController);
router.delete("/:id", deactivateScheduleController);

export default router;
