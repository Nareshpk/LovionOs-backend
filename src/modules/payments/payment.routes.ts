import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import {
  createPayment,
  getInvoicePayments,
  getPaymentById,
  getPaymentSummary,
  listPayments,
  refundPayment,
} from "./payment.controller";
import {
  validateCreatePayment,
  validateInvoiceId,
  validatePaymentId,
  validateRefundPayment,
} from "./payment.validation";

const router = Router();

router.use(requireAuth);

// Keep fixed paths before parameterized paths.
router.get("/summary", getPaymentSummary);
router.get("/invoice/:invoiceId", validateInvoiceId, getInvoicePayments);
router.get("/", listPayments);
router.post("/", validateCreatePayment, createPayment);
router.get("/:id", validatePaymentId, getPaymentById);
router.post("/:id/refund", validatePaymentId, validateRefundPayment, refundPayment);

export default router;
