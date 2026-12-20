import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import { getDashboardOverviewController } from "./dashboard.controller";

const router = Router();
router.get("/overview", requireAuth, getDashboardOverviewController);
export default router;
