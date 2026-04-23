// services/paymentService.js

import { stripe } from "../config/stripe.js";
import { getAvailabilityByChargeId } from "../utils/stripeHelper.js";
import Payment from "../models/Payment.js";
import PaymentQueue from "../models/paymentqueue.js";
import { sendToProvider } from "./pushNotificationService.js";
import Notification from "../models/Notification.js";
import Bid from "../models/Bid.js";

/**
 * Ensures queue row exists & updates it in a consistent way.
 */
async function upsertQueueFromPayment({
  payment,
  availableOn = null,
  status,
  transferId = null,
  lastError = null,
  transferredAt = null,
}) {
  const update = {
    paymentId: payment._id,
    providerId: payment.providerId,
    requestId: payment.requestId,
    bidId: payment.bidId,

    availableOn,
    status,

    lastCheckedAt: new Date(),
  };

  if (transferId) update.transferId = transferId;
  if (lastError) update.lastError = lastError;
  if (transferredAt) update.transferredAt = transferredAt;

  // Don’t wipe lastError unless you want to:
  if (!lastError) update.lastError = undefined;

  return PaymentQueue.findOneAndUpdate(
    { paymentId: payment._id, isDeleted: false },
    { $set: update, $setOnInsert: { retryCount: 0, isDeleted: false } },
    { upsert: true, new: true }
  );
}

/**
 * Attempts to transfer funds to a provider if available.
 * ALSO upserts/updates PaymentQueue so cron doesn't re-check unnecessarily,
 * and so transferred payments aren't doubled.
 */
export async function processDeliveryAndMaybeTransfer({ payment, providerStripeAccountId }) {
  try{

 
  if (!payment) throw new Error("Payment not found.");
  if (!payment.chargeId) throw new Error("Payment is missing chargeId.");
  if (!providerStripeAccountId) throw new Error("Provider missing Stripe account.");

  // If already transferred, just make queue consistent & exit
  if (payment.status === "transferred" || payment.transferId) {
    await upsertQueueFromPayment({
      payment,
      availableOn: payment.availableOn ?? null,
      status: "transferred",
      transferId: payment.transferId ?? null,
      transferredAt: new Date(),
    });

    return {
      transferred: true,
      transferId: payment.transferId ?? null,
      alreadyTransferred: true,
    };
  }

  const { available, availableOn } = await getAvailabilityByChargeId(payment.chargeId);
  
  // Update Payment.availableOn + status snapshot
  if (availableOn) {
    const changed = !payment.availableOn || payment.availableOn.getTime() !== availableOn.getTime();
    if (changed) payment.availableOn = availableOn;
  }

  if (!available) {
    payment.status = "succeeded_pending_availability";
    await payment.save();

    await upsertQueueFromPayment({
      payment,
      availableOn: availableOn ?? null,
      status: "pending",
    });

    return {
      transferred: false,
      availableOn: availableOn ? availableOn.toISOString() : null,
    };
  }

  // Funds are available now
  payment.status = "available";
  await payment.save();

  await upsertQueueFromPayment({
    payment,
    availableOn: availableOn ?? payment.availableOn ?? null,
    status: "ready_to_transfer",
  });

  try {
    // Create transfer (idempotent)
  const transfer = await stripe.transfers.create(
    {
      amount: payment.providerReceivedInCents,
      currency: payment.currency,
      destination: providerStripeAccountId,
      source_transaction: payment.chargeId,
      description: `Transfer for bid ${payment.bidId}`,
      metadata: {
        paymentId: payment._id.toString(),
        requestId: payment.requestId.toString(),
        providerId: payment.providerId.toString(),
      },
    },
    {
      // prevents double transfer if called twice
      idempotencyKey: `transfer_${payment._id.toString()}`,
    }
  );

  // Update Payment + Queue success
  payment.transferId = transfer.id;
  payment.status = "transferred";
  await payment.save();
  
const bid = await Bid.findById(payment.bidId);
  
        bid.status="transferred";
        await bid.save();


   
  
  
        

  await upsertQueueFromPayment({
    payment,
    availableOn: availableOn ?? payment.availableOn ?? null,
    status: "transferred",
    transferId: transfer.id,
    transferredAt: new Date(),
  });

          try {
          await sendToProvider({
            accountId: payment.providerId,
            title: "Your Money has been Sent!",
            messageBody: `Congratulations. Your money has been transferred to your connect account for the accepted bid #${payment.bidId}`,
            type: "money_transferred",
            extraData: { bidId: payment.bidId.toString(), requestId: payment.requestId.toString() },
          });

          await Notification.create({
            userId: payment.providerId,
            role: "provider",
            title: "Your money has been Sent!",
            body: `Congratulations. Your money has been transferred to your connect account for the accepted bid #${payment.bidId}`,
            type: "money_transferred",
            extraData: { bidId: payment.bidId.toString(), requestId: payment.requestId.toString() },
          });
        } catch (err) {
          console.log("Failed to send/store notification to provider:", err);
        }


  return {
    transferred: true,
    transferId: transfer.id,
    netCents: payment.providerReceivedInCents,
    currency: payment.currency,
  };

  } catch (error) {
    // add loger or something in future if any thing fails
    console.log('error while sending money to provider'+ error)
  }
  

}catch(error){
   // add loger or something in future if any thing fails
  console.log(error)
}
}
