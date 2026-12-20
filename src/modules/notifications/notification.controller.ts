import { Request, Response } from "express";

import {
  getMyNotifications,
  getMyNotificationsCount,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  archiveNotification,
  archiveAllNotifications,
  type NotificationRecipientType,
} from "./notification.service";

import { validateNotificationId, validateListFilters } from "./notification.validation";

interface AuthUserData {
  userId?: string;
  id?: string;
  _id?: string;
  hospitalId?: string;
  role?: string;
  roleName?: string;
  userType?: string;
}

interface AuthRequest extends Request {
  user?: AuthUserData;
  authUser?: AuthUserData;
}

function getAuthDetails(req: AuthRequest) {
  const user = req.authUser ?? req.user;

  const userId = user?.userId || user?.id || user?._id;

  const accountValues = [user?.userType, user?.role, user?.roleName].map((value) =>
    String(value || "").toUpperCase(),
  );

  if (!userId) return null;

  const isSuperAdmin = accountValues.includes("SUPER_ADMIN");

  const recipientType: NotificationRecipientType = isSuperAdmin ? "SUPER_ADMIN" : "HOSPITAL_USER";

  return { userId, recipientType };
}

/**
 * GET /api/hospital/notifications
 */
export const getMyNotificationsController = async (req: AuthRequest, res: Response) => {
  try {
    const auth = getAuthDetails(req);

    if (!auth) {
      return res.status(401).json({
        success: false,
        message: "Authenticated user ID not found.",
      });
    }

    const validationErrors = validateListFilters(req.query);

    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: validationErrors.join(" "),
      });
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));

    const filters = {
      isRead: req.query.isRead !== undefined ? String(req.query.isRead) === "true" : undefined,
      type: req.query.type ? String(req.query.type) : undefined,
      priority: req.query.priority ? String(req.query.priority) : undefined,
      status: req.query.status ? String(req.query.status) : "ACTIVE",
    };

    const [notifications, total, unreadCount] = await Promise.all([
      getMyNotifications(auth.userId, auth.recipientType, filters, page, limit),
      getMyNotificationsCount(auth.userId, auth.recipientType, filters),
      getUnreadNotificationCount(auth.userId, auth.recipientType),
    ]);

    return res.status(200).json({
      success: true,
      notifications,
      count: total,
      unreadCount,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Get notifications error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch notifications.",
    });
  }
};

/**
 * GET /api/hospital/notifications/unread-count
 */
export const getUnreadCountController = async (req: AuthRequest, res: Response) => {
  try {
    const auth = getAuthDetails(req);

    if (!auth) {
      return res.status(401).json({
        success: false,
        message: "Authenticated user ID not found.",
      });
    }

    const unreadCount = await getUnreadNotificationCount(auth.userId, auth.recipientType);

    return res.status(200).json({
      success: true,
      unreadCount,
    });
  } catch (error) {
    console.error("Get unread count error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to get unread notification count.",
    });
  }
};

/**
 * PATCH /api/hospital/notifications/:id/read
 */
export const markAsReadController = async (req: AuthRequest, res: Response) => {
  try {
    const auth = getAuthDetails(req);
    const notificationId = req.params.id;

    if (!auth) {
      return res.status(401).json({
        success: false,
        message: "Authenticated user ID not found.",
      });
    }

    if (!validateNotificationId(notificationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID.",
      });
    }

    const notification = await markNotificationAsRead(
      auth.userId,
      notificationId,
      auth.recipientType,
    );

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found or already read.",
      });
    }

    const unreadCount = await getUnreadNotificationCount(auth.userId, auth.recipientType);

    return res.status(200).json({
      success: true,
      message: "Notification marked as read.",
      notification,
      unreadCount,
    });
  } catch (error) {
    console.error("Mark notification read error:", error);

    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : "Failed to update notification.",
    });
  }
};

/**
 * PATCH /api/hospital/notifications/mark-all-read
 */
export const markAllAsReadController = async (req: AuthRequest, res: Response) => {
  try {
    const auth = getAuthDetails(req);

    if (!auth) {
      return res.status(401).json({
        success: false,
        message: "Authenticated user ID not found.",
      });
    }

    const result = await markAllNotificationsAsRead(auth.userId, auth.recipientType);

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read.",
      unreadCount: 0,
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    console.error("Mark all notifications read error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update notifications.",
    });
  }
};

/**
 * DELETE /api/hospital/notifications/:id
 *
 * Archives one notification for the authenticated recipient.
 */
export const archiveNotificationController = async (req: AuthRequest, res: Response) => {
  try {
    const auth = getAuthDetails(req);
    const notificationId = req.params.id;

    if (!auth) {
      return res.status(401).json({
        success: false,
        message: "Authenticated user ID not found.",
      });
    }

    if (!validateNotificationId(notificationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID.",
      });
    }

    const notification = await archiveNotification(auth.userId, notificationId, auth.recipientType);

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found or already archived.",
      });
    }

    const unreadCount = await getUnreadNotificationCount(auth.userId, auth.recipientType);

    return res.status(200).json({
      success: true,
      message: "Notification deleted successfully.",
      notification,
      unreadCount,
    });
  } catch (error) {
    console.error("Archive notification error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete notification.",
    });
  }
};

/**
 * DELETE /api/hospital/notifications/archive-all
 *
 * Archives all notifications for the authenticated recipient.
 */
export const archiveAllNotificationsController = async (req: AuthRequest, res: Response) => {
  try {
    const auth = getAuthDetails(req);

    if (!auth) {
      return res.status(401).json({
        success: false,
        message: "Authenticated user ID not found.",
      });
    }

    const result = await archiveAllNotifications(auth.userId, auth.recipientType);

    return res.status(200).json({
      success: true,
      message: "All notifications deleted successfully.",
      archivedCount: result.modifiedCount,
      unreadCount: 0,
    });
  } catch (error) {
    console.error("Archive all notifications error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete all notifications.",
    });
  }
};
