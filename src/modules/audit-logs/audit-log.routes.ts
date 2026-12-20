import { Router } from "express";
import {
  createAuditLogController,
  getAuditLogsController,
  getAuditLogDetailsController,
  getAuditLogSummaryController,
} from "./audit-log.controller";
import { requireAuth } from "../../middleware/auth.middleware";

const router = Router();

router.use(requireAuth);

// Restrict POST / to trusted admin/permission middleware in your application.
// Do not expose arbitrary audit creation to all authenticated users.
router.post("/", createAuditLogController);
router.get("/summary", getAuditLogSummaryController);
router.get("/", getAuditLogsController);
router.get("/:id", getAuditLogDetailsController);

export default router;
