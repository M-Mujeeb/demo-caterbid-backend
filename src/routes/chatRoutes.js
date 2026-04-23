import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import * as chatController from "../controllers/chatController.js";

const router = express.Router();

// Get all active chats for the current user (Inbox)
router.get("/inbox", authMiddleware(["requestee", "provider"]), chatController.getChatInbox);

// Get chat history for a specific bid
router.get("/history/:bidId", authMiddleware(["requestee", "provider"]), chatController.getChatHistory);

// Send a chat message
router.post("/send", authMiddleware(["requestee", "provider"]), chatController.sendMessage);

// Mark all messages in a chat as read
router.put("/read/:bidId", authMiddleware(["requestee", "provider"]), chatController.markAsRead);

export default router;
