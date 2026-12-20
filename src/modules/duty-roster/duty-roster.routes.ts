import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import {
  createDutyRoster,
  deleteDutyRoster,
  getDutyRosterById,
  getDutyRosterSummary,
  getDutyRosters,
  updateDutyRoster,
} from "./duty-roster.controller";

const router = Router();

router.use(requireAuth);

// Keep summary before /:rosterId so "summary" is not treated as an ID.
router.get("/summary", getDutyRosterSummary);
router.get("/", getDutyRosters);
router.get("/:rosterId", getDutyRosterById);
router.post("/", createDutyRoster);
router.patch("/:rosterId", updateDutyRoster);
router.delete("/:rosterId", deleteDutyRoster);

export default router;
