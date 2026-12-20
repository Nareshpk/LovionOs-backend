import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import { getOPDManagementDashboardController } from "./opd-management.controller";

const router = Router();

router.use(requireAuth);

// GET dashboard summary, doctor-wise, department-wise and recent OPD data
router.get("/dashboard", getOPDManagementDashboardController);

export default router;
