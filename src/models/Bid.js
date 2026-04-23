import mongoose from "mongoose";

const bidSchema = new mongoose.Schema(
  {
    requestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Request",
      required: true,
    },
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Provider",
      required: true,
    },
    //bid id that we are generating
    BID_ID: { type: String, required: true, unique: true },
    // Amount in cents (required)
    amountCents: { type: Number, required: true },

    // New: Amount in dollars
    amountDollars: { type: Number, required: true },

    // Currency of the bid
    currency: { type: String, default: "usd" },

    // Optional description for the bid
    description: { type: String },

    // Optional file attachment
    attachment: { type: String },

    // Bid status
    status: {
      type: String,
      enum: [
        "proposed",
        // "accepted_pending_checkout",
        "rejected",
        "paid",
        "delivered_pending_transfer",
        "transferred",
      ],
      default: "proposed",
    },
    isDeleted: { type: Boolean, default: false },
    deletedAt: Date,

  },
  { timestamps: true }
);
export default mongoose.model("Bid", bidSchema);
