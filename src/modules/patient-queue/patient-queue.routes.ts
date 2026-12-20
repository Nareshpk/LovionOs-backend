import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import {
    createPatientQueueController,
    getPatientQueuesController,
    getPatientQueueByIdController,
    updatePatientQueueController,
    deletePatientQueueController,
    callNextPatientController,
} from "./patient-queue.controller";

const router = Router();
router.use(requireAuth);

router.post("/", createPatientQueueController);
router.get("/", getPatientQueuesController);
router.post("/call-next", callNextPatientController);
router.get("/:id", getPatientQueueByIdController);
router.patch("/:id", updatePatientQueueController);
router.delete("/:id", deletePatientQueueController);

export default router;
