import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import {
  approveRefund,
  cancelRefund,
  completeRefund,
  createRefund,
  getRefundById,
  getRefundSummary,
  listRefunds,
  rejectRefund,
} from "./refund.controller";
import {
  validateCompleteRefund,
  validateCreateRefund,
  validateRefundId,
  validateRejectRefund,
} from "./refund.validation";

const router = Router();

router.use(requireAuth);

// Fixed paths must be registered before /:id.
router.get("/summary", getRefundSummary);
router.get("/", listRefunds);
router.post("/", validateCreateRefund, createRefund);
router.get("/:id", validateRefundId, getRefundById);
router.patch("/:id/approve", validateRefundId, approveRefund);
router.patch("/:id/reject", validateRefundId, validateRejectRefund, rejectRefund);
router.patch("/:id/complete", validateRefundId, validateCompleteRefund, completeRefund);
router.patch("/:id/cancel", validateRefundId, cancelRefund);

export default router;
