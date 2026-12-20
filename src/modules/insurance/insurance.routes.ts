import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import * as controller from "./insurance.controller";
import {
  validateClaim,
  validateClaimStatus,
  validateObjectIdParam,
  validatePolicy,
  validateProvider,
} from "./insurance.validation";

const router = Router();

router.use(requireAuth);

// Summary
router.get("/summary", controller.getInsuranceSummary);

// Insurance providers
router.get("/providers", controller.listProviders);
router.post("/providers", validateProvider, controller.createProvider);
router.get("/providers/:id", validateObjectIdParam(), controller.getProvider);
router.patch("/providers/:id", validateObjectIdParam(), controller.updateProvider);
router.delete("/providers/:id", validateObjectIdParam(), controller.deleteProvider);

// Patient policies
router.get("/policies", controller.listPolicies);
router.post("/policies", validatePolicy, controller.createPolicy);
router.get("/policies/:id", validateObjectIdParam(), controller.getPolicy);
router.patch("/policies/:id", validateObjectIdParam(), controller.updatePolicy);
router.delete("/policies/:id", validateObjectIdParam(), controller.deletePolicy);

// Claims
router.get("/claims", controller.listClaims);
router.post("/claims", validateClaim, controller.createClaim);
router.get("/claims/:id", validateObjectIdParam(), controller.getClaim);
router.patch(
  "/claims/:id/status",
  validateObjectIdParam(),
  validateClaimStatus,
  controller.updateClaimStatus
);

export default router;
