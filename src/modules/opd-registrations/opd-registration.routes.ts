import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";

import {
    createOPDRegistrationController,
    getOPDRegistrationsController,
    getOPDRegistrationByIdController,
    updateOPDRegistrationController,
    cancelOPDRegistrationController,
} from "./opd-registration.controller";

const router = Router();

router.use(requireAuth);

// Create OPD registration
router.post("/", createOPDRegistrationController);

// Get all OPD registrations with filters and pagination
router.get("/", getOPDRegistrationsController);

// Get OPD registration by ID
router.get("/:id", getOPDRegistrationByIdController);

// Update OPD registration
router.patch("/:id", updateOPDRegistrationController);

// Cancel OPD registration
router.patch("/:id/cancel", cancelOPDRegistrationController);

export default router;
