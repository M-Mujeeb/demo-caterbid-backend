import mongoose from "mongoose";

const supportTicketSchema = new mongoose.Schema(
  {
    ticketNumber: {
      type: String,
      required: true,
      unique: true
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      refPath: "userRole"
    },

    userRole: {
      type: String,
      enum: ["requestee", "provider"],
      required: true
    },

    subject: {
      type: String,
      required: true
    },

    description: {
      type: String,
      required: true
    },

    issueType: {
      type: String,
      required: true
    },

    status: {
      type: String,
      enum: ["open", "pending", "closed"],
      default: "open"
    },

    lastMessageAt: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
);

const SupportTicket = mongoose.model("SupportTicket", supportTicketSchema);



export default SupportTicket;