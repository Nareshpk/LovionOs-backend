import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import {
  createMedicalReportController,
  getMedicalReportsController,
  getMedicalReportByIdController,
  updateMedicalReportController,
  updateMedicalReportStatusController,
  deleteMedicalReportController,
  getMedicalReportSummaryController,
} from "./medical-report.controller";

const router = Router();

router.use(requireAuth);

router.get("/summary", getMedicalReportSummaryController);
router.get("/", getMedicalReportsController);
router.post("/", createMedicalReportController);
router.get("/:id", getMedicalReportByIdController);
router.patch("/:id", updateMedicalReportController);
router.patch("/:id/status", updateMedicalReportStatusController);
router.delete("/:id", deleteMedicalReportController);

export default router;
