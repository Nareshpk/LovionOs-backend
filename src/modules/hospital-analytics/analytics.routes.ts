import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import { analyticsOverview } from "./analytics.controller";
const router=Router();
router.get("/overview",requireAuth,analyticsOverview);
export default router;
