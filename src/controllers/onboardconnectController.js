import Provider from "../models/Provider.js";
import { stripe } from "../config/stripe.js";
import { config } from "../config/env.js";

/**
 * @desc Create Stripe onboarding link for a provider
 */
export const createOnboardingLink = async (req, res) => {
  try {
    const provider = await Provider.findById(req.user.id); // ✅ fixed: was modelId
    if (!provider)
      return res.status(404).json({ success: false, message: "Provider not found" });

    // Create Stripe account if not already created
    if (!provider.stripeAccountId) {
      const account = await stripe.accounts.create({
        type: "express",
        email: provider.email,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        metadata: { providerId: String(provider._id) },
      });

      provider.stripeAccountId = account.id;
      await provider.save();
    }

    // Generate onboarding link
    const link = await stripe.accountLinks.create({
      account: provider.stripeAccountId,
      refresh_url: config.connect.refreshUrl,
      return_url: config.connect.returnUrl,
      type: "account_onboarding",
    });

    res.json({
      success: true,
      url: link.url,
      accountId: provider.stripeAccountId,
    });
  } catch (error) {
    console.error("Stripe onboarding error:", error);
    res
      .status(500)
      .json({ success: false, message: "Failed to create onboarding link", error: error.message });
  }
};

/**
 * @desc Get provider's Stripe account status
 */
export const getStripeAccountStatus = async (req, res) => {
  try {
    const provider = await Provider.findById(req.user.id); // ✅ fixed
    if (!provider)
      return res.status(404).json({ success: false, message: "Provider not found" });

    if (!provider.stripeAccountId) {
      return res.json({
        success: true,
        onboarded: false,
        charges_enabled: false,
        payouts_enabled: false,
        message: "Provider has not started onboarding.",
      });
    }

    const acct = await stripe.accounts.retrieve(provider.stripeAccountId);

    res.json({
      success: true,
      onboarded: acct.details_submitted,
      accountId: acct.id,
      charges_enabled: acct.charges_enabled,
      payouts_enabled: acct.payouts_enabled,
      requirements: acct.requirements,
    });
  } catch (error) {
    console.error("Stripe account status error:", error);
    res
      .status(500)
      .json({ success: false, message: "Failed to fetch Stripe account status", error: error.message });
  }
};

/**
 * @desc Create Stripe login link (for providers who already onboarded)
 */
export const createLoginLink = async (req, res) => {
  try {
    const provider = await Provider.findById(req.user.id); // ✅ fixed
    if (!provider)
      return res.status(404).json({ success: false, message: "Provider not found" });

    if (!provider.stripeAccountId)
      return res.status(400).json({ success: false, message: "Provider not onboarded" });

    const link = await stripe.accounts.createLoginLink(provider.stripeAccountId);
    res.json({ success: true, url: link.url });
  } catch (error) {
    console.error("Stripe login link error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create Stripe login link",
      error: error.message,
    });
  }
};

/**
 * @desc Test endpoint — used for debugging onboarding issues
 */
export const test = async (req, res) => {
  try {
    const provider = await Provider.findById(req.user.id); // ✅ fixed

    if (!provider)
      return res.status(404).json({ success: false, message: "Provider not found" });

    if (!provider.stripeAccountId) {
      return res.json({
        success: true,
        onboarded: false,
        charges_enabled: false,
        payouts_enabled: false,
        message: "Provider does not have a Stripe account yet.",
      });
    }

    const account = await stripe.accounts.retrieve(provider.stripeAccountId);

    const isOnboarded =
      account.details_submitted &&
      account.charges_enabled &&
      account.payouts_enabled;

    res.json({
      success: true,
      accountId: account.id,
      onboarded: isOnboarded,
      charges_enabled: account.charges_enabled,
      payouts_enabled: account.payouts_enabled,
      requirements: account.requirements,
      message: isOnboarded
        ? "Provider is fully onboarded and payments are enabled."
        : "Provider is not fully onboarded or missing requirements.",
    });
  } catch (error) {
    console.error("Stripe test error:", error);
    res.status(500).json({
      success: false,
      message: "Stripe test failed",
      error: error.message,
    });
  }
};

// Shown if Stripe says link expired or user restarts onboarding
export const handleRefresh = (req, res) => {
  res.send(`
    <html>
      <body style="font-family:sans-serif;text-align:center;margin-top:50px;">
        <h2>Onboarding link expired</h2>
        <p>Please go back to the CaterBid app and start onboarding again.</p>
      </body>
    </html>
  `);
};

// Called by Stripe when onboarding finishes or user exits
export const handleReturn = (req, res) => {
  // Redirect back into mobile app
  res.redirect(303, config.mobile.returnDeepLink);
};

