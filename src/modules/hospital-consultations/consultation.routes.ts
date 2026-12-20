import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import {
  createConsultationHandler,
  deleteConsultationHandler,
  getConsultationByIdHandler,
  getConsultationsHandler,
  updateConsultationHandler,
} from "./consultation.controller";

const router = Router();

router.use(requireAuth);

router.post("/", createConsultationHandler);
router.get("/", getConsultationsHandler);
router.get("/:id", getConsultationByIdHandler);
router.patch("/:id", updateConsultationHandler);
router.delete("/:id", deleteConsultationHandler);

export default router;
