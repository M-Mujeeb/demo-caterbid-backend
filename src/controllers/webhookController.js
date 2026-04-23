import { stripe } from "../config/stripe.js";
import { config } from "../config/env.js";
import Payment from "../models/Payment.js";
import Bid from "../models/Bid.js";
import Request from "../models/Request.js";
import Provider from "../models/Provider.js";
import PaymentQueue from "../models/paymentqueue.js";
import WebhookError from "../models/WebhookError.js";
import { sendToRequestee, sendToProvider } from "../services/pushNotificationService.js";
import Notification from "../models/Notification.js";
import { logStripeWebhookError } from "../utils/stripeWebhookLogger.js";

/**
 * Core processing logic for checkout.session.completed
 */
export const processCheckoutSessionCompleted = async (event) => {
  const session = event.data.object;
  let payment = null;

  try {
    // Retrieve PaymentIntent
    const pi = await stripe.paymentIntents.retrieve(session.payment_intent);
    const chargeId = pi.latest_charge;

    // Find payment in DB
    payment = await Payment.findOne({ checkoutSessionId: session.id });
    if (!payment) {
      console.warn("No Payment found for session:", session.id);
      return;
    }
    console.log(`[Webhook] Payment found: ${payment._id} for session: ${session.id}`);

    // Update payment record
    payment.paymentIntentId = pi.id;
    payment.chargeId = chargeId;
    payment.status = "succeeded_pending_availability";
    await payment.save();

    // Update bid + request
    const bid = await Bid.findById(payment.bidId).populate("requestId");
    if (bid) {
      console.log(`[Webhook] Updating bid ${bid._id}. Current status: ${bid.status}`);
      bid.status = "paid";
      await bid.save();
      console.log(`[Webhook] Bid ${bid._id} updated to status: ${bid.status}`);

      const request = bid.requestId;
      if (request) {
        console.log(`[Webhook] Updating request ${request._id}. Current status: ${request.status}`);
        request.status = "awarded";
        request.acceptedBidId = bid._id;
        await request.save();
        console.log(`[Webhook] Request ${request._id} updated to status: ${request.status}`);

        // Reject other bids
        await Bid.updateMany(
          { requestId: request._id, _id: { $ne: bid._id } },
          { $set: { status: "rejected" } }
        );

        // -------------------------
        // NOTIFICATIONS
        // -------------------------

        // Requestee
        try {
          await sendToRequestee({
            accountId: request.requesteeId,
            title: "Bid Accepted and Paid!",
            messageBody: `The bid for your request "${request.title}" has been successfully accepted and paid for.`,
            type: "bid_accepted",
            extraData: { bidId: bid._id.toString(), requestId: request._id.toString() },
          });

          await Notification.create({
            userId: request.requesteeId,
            role: "requestee",
            title: "Bid Accepted and Paid!",
            body: `The bid for your request "${request.title}" has been successfully accepted and paid for.`,
            type: "bid_accepted",
            extraData: {
              bidId: bid._id,
              requestId: request._id,
              paymentId: payment._id,
            },
          });
        } catch (err) {
          console.log("Failed to send/store notification to requestee:", err);
        }

        // Provider
        try {
          await sendToProvider({
            accountId: bid.providerId,
            title: "Your Bid has been Accepted!",
            messageBody: `Congratulations! Your bid for the request "${request.title}" has been accepted and paid for.`,
            type: "bid_accepted",
            extraData: { bidId: bid._id.toString(), requestId: request._id.toString() },
          });

          await Notification.create({
            userId: bid.providerId,
            role: "provider",
            title: "Your Bid has been Accepted!",
            body: `Your bid for the request "${request.title}" has been accepted and paid for.`,
            type: "bid_accepted",
            extraData: {
              bidId: bid._id,
              requestId: request._id,
              paymentId: payment._id,
            },
          });
        } catch (err) {
          console.log("Failed to send/store notification to provider:", err);
        }
      }
    }

    // Add to PaymentQueue if not already added
    const provider = await Provider.findById(payment.providerId);
    if (provider) {
      const existingQueue = await PaymentQueue.findOne({ paymentId: payment._id });
      if (!existingQueue) {
        await PaymentQueue.create({
          paymentId: payment._id,
          providerId: payment.providerId,
          requestId: payment.requestId,
          bidId: payment.bidId,
          availableOn: null,
          status: "pending",
        });
        console.log(`PaymentQueue entry created for payment ${payment._id}`);
      }
    }

    console.log(`Checkout completed processed for payment ${payment._id}`);
    return payment;
  } catch (err) {
    console.error("Error processing checkout.session.completed:", err);

    // Log error for admin
    await WebhookError.create({
      paymentId: payment?._id,
      eventType: event.type,
      errorMessage: err.message,
      stack: err.stack,
      rawEvent: event,
      resolved: false,
    });

    if (payment) {
      payment.status = "processing_error";
      await payment.save();
    }

    throw err;
  }
};

/**
 * Main webhook handler
 */
export const handleStripeWebhook = async (req, res) => {
  const sig = req.headers["stripe-signature"];
  let event;
  console.log("SIG HEADER PRESENT?", Boolean(req.headers["stripe-signature"]));
  console.log("BODY IS BUFFER?", Buffer.isBuffer(req.body));
  console.log("CONTENT-TYPE:", req.headers["content-type"]);

  console.log("signature:", sig);
  console.log("env sig " + config.stripe.webhookSecret)


  try {
    event = stripe.webhooks.constructEvent(req.body, sig, config.stripe.webhookSecret);

  } catch (err) {

    logStripeWebhookError({
      stage: "signature_verification",
      error: err.message,
      headers: {
        "stripe-signature": sig,
        "content-type": req.headers["content-type"],
      },
      bodyInfo: {
        isBuffer: Buffer.isBuffer(req.body),
        length: req.body?.length,
      },
    });
    console.error("Webhook signature verification failed:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  if (event.type === "checkout.session.completed") {
    try {
      await processCheckoutSessionCompleted(event);
      return res.json({ received: true });
    } catch (err) {
      return res.status(500).json({ message: "Error processing webhook." });
    }
  }

  return res.json({ received: true });
};
