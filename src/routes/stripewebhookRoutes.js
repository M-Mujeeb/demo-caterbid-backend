// src/routes/stripeWebhookRoutes.js
import express from "express";
import { handleStripeWebhook } from "../controllers/webhookController.js";

const router = express.Router();

// Stripe platform webhooks
router.post(
  "/webhooks/stripe",
  express.raw({ type: "application/json" }),
  handleStripeWebhook
);

// Stripe Connect webhooks (same handler; branch on event.account inside)
router.post(
  "/webhooks/stripe/connect",
  express.raw({ type: "application/json" }),
  handleStripeWebhook
);

export default router;
