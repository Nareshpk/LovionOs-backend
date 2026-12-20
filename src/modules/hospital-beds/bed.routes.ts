import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import {
  createBed,
  getBeds,
  getBedById,
  updateBed,
  deleteBed,
} from "./bed.controller";

const router = Router();

router.use(requireAuth);

router.get("/", getBeds);
router.post("/", createBed);
router.get("/:id", getBedById);
router.put("/:id", updateBed);
router.delete("/:id", deleteBed);

export default router;
