import { Router } from "express";

import {
  createAppointment,
  getAppointments,
  getAppointmentById,
  getAvailableSlots,
  updateAppointmentStatus,
  rescheduleAppointment,
} from "./appointment.controller";

import { validateCreateAppointment, validateAppointmentStatus } from "./appointment.validation";

import { requireAuth } from "../../middleware/auth.middleware";

const router = Router();

router.use(requireAuth);

// Available doctor slots
router.get("/available-slots", getAvailableSlots);

// Create appointment
router.post("/", validateCreateAppointment, createAppointment);

// List appointments
router.get("/", getAppointments);

// Get appointment details
router.get("/:id", getAppointmentById);

// Update appointment status
router.patch("/:id/status", validateAppointmentStatus, updateAppointmentStatus);

// Reschedule appointment
router.patch("/:id/reschedule", rescheduleAppointment);

export default router;
