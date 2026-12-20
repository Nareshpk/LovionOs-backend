import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import { liveOperationsOverview } from "./live-operations.controller";

const router = Router();
router.get("/overview", requireAuth, liveOperationsOverview);
export default router;
