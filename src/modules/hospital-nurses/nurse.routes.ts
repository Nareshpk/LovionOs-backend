import { Router } from "express";
import {
  createNurse,
  getNurses,
  getNurseById,
  updateNurse,
  deactivateNurse,
} from "./nurse.controller";
import { uploadNurseFiles } from "./nurse.upload";
import { requireAuth } from "../../middleware/auth.middleware";

const router = Router();

router.use(requireAuth);

router.post("/", uploadNurseFiles, createNurse);
router.get("/", getNurses);
router.get("/:id", getNurseById);
router.put("/:id", uploadNurseFiles, updateNurse);
router.patch("/:id/deactivate", deactivateNurse);

export default router;
