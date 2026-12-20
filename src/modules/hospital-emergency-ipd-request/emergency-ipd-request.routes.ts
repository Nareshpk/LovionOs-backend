import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware";

import {
  acceptRequest,
  createRequest,
  getByEmergency,
  getRequest,
  listRequests,
  rejectRequest,
} from "./emergency-ipd-request.controller";

const router = Router();

router.use(requireAuth);

// Create request
router.post("/", createRequest);

// List requests
router.get("/", listRequests);

// Get request by Emergency ID
router.get("/by-emergency/:emergencyId", getByEmergency);

// Accept / Reject
router.patch("/:id/accept", acceptRequest);
router.patch("/:id/reject", rejectRequest);

// Get request by ID
router.get("/:id", getRequest);

export default router;
