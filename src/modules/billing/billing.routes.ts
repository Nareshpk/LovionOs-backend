import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import {
  createBilling,
  deleteBilling,
  getBillingById,
  getBillingSummary,
  listBillings,
  updateBilling,
  updateBillingStatus,
} from "./billing.controller";
import {
  validateBillingId,
  validateBillingStatus,
  validateCreateBilling,
  validateUpdateBilling,
} from "./billing.validation";

const router = Router();

router.use(requireAuth);

// Keep the summary route before /:id.
router.get("/summary", getBillingSummary);
router.get("/", listBillings);
router.post("/", validateCreateBilling, createBilling);
router.get("/:id", validateBillingId, getBillingById);
router.patch("/:id", validateBillingId, validateUpdateBilling, updateBilling);
router.patch("/:id/status", validateBillingId, validateBillingStatus, updateBillingStatus);
router.delete("/:id", validateBillingId, deleteBilling);

export default router;
