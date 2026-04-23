import { stripe } from '../config/stripe.js';

/**
 * Retrieves charge availability date from Stripe
 * @param {string} chargeId - Stripe charge ID
 * @param {object} opts - Optional Stripe options (e.g., { stripeAccount })
 * @returns {Promise<{ available: boolean, availableOn: Date | null }>}
 */
export async function getAvailabilityByChargeId(chargeId, opts = {}) {
  if (!chargeId) return { available: false, availableOn: null };

  try {
    const charge = await stripe.charges.retrieve(chargeId, {
      expand: ['balance_transaction'],
      ...opts, // merged options (e.g., for connected accounts)
    });

    const availableOnUnix = charge?.balance_transaction?.available_on ?? null;

    if (!availableOnUnix) return { available: false, availableOn: null };

    const availableOn = new Date(availableOnUnix * 1000);

    return {
      available: availableOn <= new Date(),
      availableOn,
    };
  } catch (err) {
    console.error('get availability by charge id failed:', err);
    return { available: false, availableOn: null };
  }
}
