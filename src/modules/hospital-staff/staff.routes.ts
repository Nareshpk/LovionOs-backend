import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import {
  createStaff,
  getStaff,
  getStaffDetails,
  updateStaff,
  deleteStaff,
  uploadStaffProfile,
  removeStaffProfile,
} from "./staff.controller";
import { staffProfileUpload } from "./staff.upload";
const router = Router();
router.use(requireAuth);
router.post("/", createStaff);
router.get("/", getStaff);
router.get("/:id", getStaffDetails);
router.put("/:id", updateStaff);
router.delete("/:id", deleteStaff);
router.post("/:id/profile-image", staffProfileUpload.single("profileImage"), uploadStaffProfile);
router.delete("/:id/profile-image", removeStaffProfile);
export default router;
