import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import {
  getNotifications,
  markAsRead,
  clearNotifications,
  deleteNotification
} from "../controllers/NotificationController.js";

const router = express.Router();

/**
 * Get notifications for the authenticated user
 * Supports both requestees and providers
 */
router.get(
  "/",
  authMiddleware(["requestee", "provider"]),
  getNotifications
);

/**
 * Mark selected notifications as read
 */
router.post(
  "/mark-as-read",
  authMiddleware(["requestee", "provider"]),
  markAsRead
);

/**
 * Clear all notifications for the user
 */
router.delete(
  "/clear-notifications",
  authMiddleware(["requestee", "provider"]),
  clearNotifications
);

/**
 * Clear only one notification for the user
 */
router.delete(
  "/:notificationId",               // :notificationId param
  authMiddleware(["requestee", "provider"]),
  deleteNotification                // controller function
);

export default router;
