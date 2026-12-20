import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import {
  checkIn,
  checkOut,
  createManualAttendance,
  deleteAttendance,
  getAttendance,
  getAttendanceSummary,
  updateAttendance,
} from "./attendance.controller";

const router = Router();

router.use(requireAuth);

router.get("/summary", getAttendanceSummary);
router.get("/", getAttendance);
router.post("/check-in", checkIn);
router.patch("/:attendanceId/check-out", checkOut);
router.post("/manual", createManualAttendance);
router.patch("/:attendanceId", updateAttendance);
router.delete("/:attendanceId", deleteAttendance);

export default router;
