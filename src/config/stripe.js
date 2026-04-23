import Stripe from "stripe";
import { config } from "../config/env.js";

console.log("Stripe key length:", config.stripe.secretKey.length);
console.log("Stripe key preview:", config.stripe.secretKey.slice(0, 10));

export const stripe = new Stripe(config.stripe.secretKey, {
  apiVersion: "2024-06-20",
});
