import Notification from "../models/Notification.js";

/**
 * Get all notifications for the logged-in user
 */
export const getNotifications = async (req, res) => {
  const userId = req.user._id;
  const role = req.role.toLowerCase();

  try {
    const notifications = await Notification.find({ userId, role })
      .sort({ createdAt: -1 })
      .limit(50);

    return res.json(notifications);
  } catch (err) {
    console.error("Error fetching notifications:", err);
    return res.status(500).json({ error: "Server error" });
  }
};


/**
 * Mark one or multiple notifications as read
 */
export const markAsRead = async (req, res) => {
  const { notificationIds } = req.body;
  const userId = req.user._id;
  const role = req.role.toLowerCase();

  if (!notificationIds || !Array.isArray(notificationIds))
    return res.status(400).json({ error: "notificationIds array required" });

  try {
    await Notification.updateMany(
      { _id: { $in: notificationIds }, userId, role },
      { $set: { read: true } }
    );

    return res.json({ message: "Notifications marked as read" });
  } catch (err) {
    console.error("Error marking notifications as read:", err);
    return res.status(500).json({ error: "Server error" });
  }
};


/**
 * Optional: Clear all notifications for the user
 */
export const clearNotifications = async (req, res) => {
  const userId = req.user._id;
  const role = req.role.toLowerCase();

  try {
    await Notification.deleteMany({ userId, role });
    return res.json({ message: "All notifications cleared" });
  } catch (err) {
    console.error("Error clearing notifications:", err);
    return res.status(500).json({ error: "Server error" });
  }
};


export const deleteNotification = async (req, res) => {
  try {
    const userId = req.user._id;
    const role = req.role.toLowerCase();
    const { notificationId } = req.params;

    
    const deleted = await Notification.findOneAndDelete({
      _id: notificationId,
      userId,
      role,
    });

    if (!deleted) {
      return res
        .status(404)
        .json({ error: "Notification not found or not authorized" });
    }

    return res.json({ message: "Notification deleted successfully" });
  } catch (err) {
    console.error("Error deleting notification:", err);
    res.status(500).json({ error: "Server error check logs" });
  }
};
