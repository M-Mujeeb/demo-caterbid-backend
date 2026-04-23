import Requestee from "../models/Requestee.js";
import Provider from "../models/Provider.js";

/**
 * Helper: get the correct Mongoose model based on role
 */
const getModel = (role) => {
  if (role === "requestee") return Requestee;
  if (role === "provider") return Provider;
  return null;
};

/**
 * Register a device token for push notifications
 */
export const registerToken = async (req, res) => {
  try {
    const { role, accountId, requesteeId, providerId, token } = req.body;

    // Support multiple naming conventions
    const userId = accountId || requesteeId || providerId;

    if (!role || !userId || !token) {
      return res.status(400).json({
        error: "role, requesteeId/providerId (or accountId), and token are required",
      });
    }

    const Model = getModel(role);
    if (!Model) {
      return res.status(400).json({ error: "Invalid role" });
    }

    // Try updating user
    const result = await Model.updateOne(
      { _id: userId },
      { $addToSet: { device_tokens: token } }
    );

    // No match? User not found
    if (result.matchedCount === 0) {
      return res.status(404).json({ error: "Not found" });
    }

    return res.status(200).json({ message: "Device token registered successfully" });
  } catch (err) {
    console.error("Error registering device token:", err);
    return res.status(500).json({ error: "Server error" });
  }
};

/**
 * Remove a device token (for logout / device unlink)
 */
export const removeToken = async (req, res) => {
  try {
    const { role, accountId, requesteeId, providerId, token } = req.body;

    const userId = accountId || requesteeId || providerId;

    if (!role || !userId || !token) {
      return res.status(400).json({
        error: "role, requesteeId/providerId (or accountId), and token are required",
      });
    }

    const Model = getModel(role);
    if (!Model) {
      return res.status(400).json({ error: "Invalid role" });
    }

    const result = await Model.updateOne(
      { _id: userId },
      { $pull: { device_tokens: token } }
    );

    if (result.matchedCount === 0) {
      return res.status(404).json({ error: "Not found" });
    }

    return res.status(200).json({ message: "Device token removed successfully" });
  } catch (err) {
    console.error("Error removing device token:", err);
    return res.status(500).json({ error: "Server error" });
  }
};
