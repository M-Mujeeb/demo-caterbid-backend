import mongoose from "mongoose";

const supportTicketMessageSchema = new mongoose.Schema(
  {
    ticketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SupportTicket",
      required: true
    },

    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      refPath: "senderRole"
    },

    senderRole: {
      type: String,
      enum: ["requestee", "provider", "admin"],
      required: true
    },

    message: {
      type: String,
      required: true
    }
  },
  { timestamps: true }
);

const SupportTicketMessage = mongoose.model(
  "SupportTicketMessage",
  supportTicketMessageSchema
);

export default SupportTicketMessage;