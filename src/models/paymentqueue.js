import mongoose from "mongoose";

const paymentQueueSchema = new mongoose.Schema({
  // Link to payment record
  paymentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Payment",
    required: true,
    unique: true // each payment only appears once in the queue
  },

  // For easy access
  providerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Provider",
    required: true,
  },

  requestId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Request",
    required: true,
  },

  bidId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Bid",
    required: true,
  },

  // Stripe data
  availableOn: { type: Date, default: null }, // when funds become available (from Stripe)
  transferId: { type: String }, // filled when transfer actually happens

  // Status of the queue job
  status: {
    type: String,
    enum: [
      "pending",             // waiting for availableOn
      "ready_to_transfer",   // funds are available, waiting for transfer execution
      "transfer_initiated",  // transfer call made to Stripe
      "transferred",         // transfer confirmed
      "failed"               // transfer failed (will retry)
    ],
    default: "pending",
  },

  // How many times we retried
  retryCount: { type: Number, default: 0 },

  // Error message if failed
  lastError: { type: String },

  // When it was last checked
  lastCheckedAt: { type: Date, default: null },

  // When transfer completed
  transferredAt: { type: Date },

  // Soft delete in case you want cleanup
  isDeleted: { type: Boolean, default: false },
  deletedAt: Date,
}, { timestamps: true });

// Optional index for faster lookups by time
paymentQueueSchema.index({ availableOn: 1, status: 1 });

export default mongoose.model("PaymentQueue", paymentQueueSchema);
