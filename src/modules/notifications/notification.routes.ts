import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware";

import {
  getMyNotificationsController,
  getUnreadCountController,
  markAsReadController,
  markAllAsReadController,
  archiveNotificationController,
  archiveAllNotificationsController,
} from "./notification.controller";

const router = Router();

// GET /api/hospital/notifications
router.get("/", requireAuth, getMyNotificationsController);

// GET /api/hospital/notifications/unread-count
router.get("/unread-count", requireAuth, getUnreadCountController);

// PATCH /api/hospital/notifications/mark-all-read
router.patch("/mark-all-read", requireAuth, markAllAsReadController);

// DELETE /api/hospital/notifications/archive-all
// Keep this before parameter routes.
router.delete("/archive-all", requireAuth, archiveAllNotificationsController);

// PATCH /api/hospital/notifications/:id/read
router.patch("/:id/read", requireAuth, markAsReadController);

// DELETE /api/hospital/notifications/:id
router.delete("/:id", requireAuth, archiveNotificationController);

export default router;
