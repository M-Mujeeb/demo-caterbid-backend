import Message from "../models/Message.js";
import Bid from "../models/Bid.js";
import Request from "../models/Request.js";
import Provider from "../models/Provider.js";
import Requestee from "../models/Requestee.js";
import { sendPushToAccount } from "../services/pushNotificationService.js";
import Notification from "../models/Notification.js";

/**
 * Send a chat message (HTTP fallback)
 */
export const sendMessage = async (req, res) => {
  try {
    const { bidId, content } = req.body;
    const senderId = req.user._id;
    const senderModel = req.model; 

    if (!content || content.trim() === "") {
      return res.status(400).json({ error: "Message content cannot be empty" });
    }

    const bid = await Bid.findById(bidId).populate("requestId");
    if (!bid) return res.status(404).json({ error: "Bid not found" });

    const allowedStatuses = ["paid", "delivered_pending_transfer", "transferred"];
    if (!allowedStatuses.includes(bid.status)) {
      return res.status(403).json({ error: "Chat is only available for paid bids" });
    }

    const isRequestee = senderModel === "Requestee" && bid.requestId.requesteeId.toString() === senderId.toString();
    const isProvider = senderModel === "Provider" && bid.providerId.toString() === senderId.toString();

    if (!isRequestee && !isProvider) {
      return res.status(403).json({ error: "Not authorized to send messages in this chat" });
    }

    const message = await Message.create({
      requestId: bid.requestId._id,
      bidId: bid._id,
      senderId,
      senderModel,
      content,
    });

    let recipientId, recipientRole;
    if (isRequestee) {
      recipientId = bid.providerId;
      recipientRole = "provider";
    } else {
      recipientId = bid.requestId.requesteeId;
      recipientRole = "requestee";
    }

    try {
      if (req.io) {
        req.io.to(bidId.toString()).emit("new_chat_message", message);
      }

      await sendPushToAccount({
        role: recipientRole,
        accountId: recipientId,
        title: `${req.user.name}`,
        messageBody: content.length > 50 ? content.substring(0, 47) + "..." : content,
        type: "new_chat_message",
        extraData: {
          bidId: bid._id.toString(),
          requestId: bid.requestId._id.toString(),
          messageId: message._id.toString(),
        },
      });
    } catch (pushErr) {
      console.error("Chat push notification failed:", pushErr.message);
    }

    res.status(201).json(message);
  } catch (err) {
    console.error("Send message error:", err);
    res.status(500).json({ error: err.message });
  }
};

/**
 * Get chat history for a specific bid (with pagination)
 */
export const getChatHistory = async (req, res) => {
  try {
    const { bidId } = req.params;
    const { page = 1, limit = 50 } = req.query;
    const userId = req.user._id;


    const bid = await Bid.findById(bidId).populate("requestId");
    if (!bid) return res.status(404).json({ error: "Bid not found" });

    const isRequestee = bid.requestId.requesteeId.toString() === userId.toString();
    const isProvider = bid.providerId.toString() === userId.toString();

    if (!isRequestee && !isProvider) {
      return res.status(403).json({ error: "Not authorized to view this chat" });
    }


    const skip = (parseInt(page) - 1) * parseInt(limit);
    const messages = await Message.find({ bidId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .lean();

    const chronologicalMessages = messages.reverse();

    const totalMessages = await Message.countDocuments({ bidId });


    res.json({
      messages: chronologicalMessages,
      pagination: {
        total: totalMessages,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(totalMessages / limit),
      },
    });
  } catch (err) {
    console.error("Get chat history error:", err);
    res.status(500).json({ error: err.message });
  }
};

/**
 * Get all active chats for the current user (Inbox)
 */
export const getChatInbox = async (req, res) => {
  try {
    const userId = req.user._id;
    const userModel = req.model;

    let query = {};
    if (userModel === "Provider") {
      query = { providerId: userId };
    } else {
      const requests = await Request.find({ requesteeId: userId }).select("_id");
      const requestIds = requests.map((r) => r._id);
      query = { requestId: { $in: requestIds } };
    }

    const bids = await Bid.find(query)
      .populate("requestId", "title requesteeId")
      .populate("providerId", "name profilePicture")
      .lean();

    const chatListWithNulls = await Promise.all(
      bids.map(async (bid) => {
        const lastMessage = await Message.findOne({ bidId: bid._id })
          .sort({ createdAt: -1 })
          .lean();

        if (!lastMessage) return null; 

        const unreadCount = await Message.countDocuments({
          bidId: bid._id,
          senderId: { $ne: userId },
          read: false,
        });

        let otherUser = null;
        if (userModel === "Provider") {
          const requestee = await Requestee.findById(bid.requestId.requesteeId)
            .select("name profilePicture")
            .lean();
          otherUser = {
            id: requestee?._id,
            name: requestee?.name,
            profilePicture: requestee?.profilePicture,
            role: "Requestee",
          };
        } else {
          otherUser = {
            id: bid.providerId?._id,
            name: bid.providerId?.name,
            profilePicture: bid.providerId?.profilePicture,
            role: "Provider",
          };
        }

        const userRole = userModel === "Provider" ? "provider" : "requestee";

        return {
          bidId: bid._id,
          bid_ID: bid.BID_ID,
          requestTitle: bid.requestId.title,
          user_role: userRole,
          bid_status: bid.status,
          otherUser,
          lastMessage: {
            content: lastMessage.content,
            createdAt: lastMessage.createdAt,
            senderId: lastMessage.senderId,
          },
          unreadCount,
          updatedAt: lastMessage.createdAt,
        };
      })
    );

    const chatList = chatListWithNulls.filter((chat) => chat !== null);

    chatList.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

    res.json(chatList);
  } catch (err) {
    console.error("Get chat inbox error:", err);
    res.status(500).json({ error: err.message });
  }
};

/**
 * Mark all messages in a chat as read
 */
export const markAsRead = async (req, res) => {
  try {
    const { bidId } = req.params;
    const userId = req.user._id;

    await Message.updateMany(
      { bidId, senderId: { $ne: userId }, read: false },
      { $set: { read: true } }
    );

    res.json({ success: true, message: "Messages marked as read" });
  } catch (err) {
    console.error("Mark as read error:", err);
    res.status(500).json({ error: err.message });
  }
};
