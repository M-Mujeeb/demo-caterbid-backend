import Request from "../models/Request.js";
import Bid from "../models/Bid.js";
import Provider from "../models/Provider.js";
import Payment from "../models/Payment.js";
import { processDeliveryAndMaybeTransfer } from "../services/paymentService.js";

export const markRequestDelivered = async (req, res) => {
  try {
    const request = await Request.findById(req.params.id);
    if (!request) return res.status(404).json({ success: false, message: "Request not found" });

    if (String(request.requesteeId) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    if (!request.acceptedBidId) {
      return res.status(409).json({ success: false, message: "No accepted bid" });
    }

    const bid = await Bid.findById(request.acceptedBidId);
    if (!bid) return res.status(404).json({ success: false, message: "Accepted bid not found" });

    const payment = await Payment.findOne({ bidId: bid._id }).sort({ createdAt: -1 });
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found" });

    const provider = await Provider.findById(bid.providerId);
    if (!provider?.stripeAccountId) {
      return res.status(409).json({ success: false, message: "Provider missing Stripe account" });
    }

    // Update statuses
    request.status = "delivered";
    bid.status = "delivered_pending_transfer";
    await Promise.all([request.save(), bid.save()]);

    // Trigger transfer logic (also updates/creates PaymentQueue)
    const result = await processDeliveryAndMaybeTransfer({
      payment,
      providerStripeAccountId: provider.stripeAccountId,
    });

    return res.json({ success: true, result });
  } catch (err) {
    console.error("markRequestDelivered error:", err);
    return res.status(500).json({ success: false, message: err.message || "Internal server error" });
  }
};
