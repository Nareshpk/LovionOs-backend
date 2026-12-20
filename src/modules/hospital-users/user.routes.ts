import { Router } from "express";

import {
  createHospitalUser,
  getUsers,
  getUserDetails,
  updateHospitalUser,
  resetUserPassword,
  deactivateUser,
} from "./user.controller";
import { requireAuth } from "../../middleware/auth.middleware";

const router = Router();

router.use(requireAuth);

router.post("/", createHospitalUser);
router.get("/", getUsers);
router.get("/:id", getUserDetails);
router.put("/:id", updateHospitalUser);
router.patch("/:id/reset-password", resetUserPassword);
router.delete("/:id", deactivateUser);

export default router;
