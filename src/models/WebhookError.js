import mongoose from "mongoose";

const webhookErrorSchema = new mongoose.Schema({
  paymentId: { type: mongoose.Schema.Types.ObjectId, ref: "Payment", required: false },
  eventType: { type: String, required: true },
  errorMessage: { type: String, required: true },
  stack: { type: String },
  rawEvent: { type: Object },
  resolved: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  resolvedAt: { type: Date },
});

export default mongoose.model("WebhookError", webhookErrorSchema);
