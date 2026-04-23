import PaymentQueue from "../models/paymentqueue.js";
import Payment from "../models/Payment.js";
import Provider from "../models/Provider.js";
import { stripe } from "../config/stripe.js";
import { getAvailabilityByChargeId } from "../utils/stripeHelper.js";
import { sendToProvider } from "./pushNotificationService.js";
import Notification from "../models/Notification.js";
import Bid from "../models/Bid.js";

import {
  startCronjobLog,
  logQueueItem,
  endCronjobLog,
} from "../utils/transferCronjobLogs.js";


 const runTransfers = async () => {
  console.log("Cronjob started: Checking PaymentQueue for available transfers...");

   startCronjobLog(); // ✅ START LOG
  const now = new Date();

  try {
    const queueItems = await PaymentQueue.find({
      isDeleted: false,
      status: { $in: ["pending", "ready_to_transfer", "failed"] },
    }).populate("paymentId");

    if (!queueItems.length) {
      console.log("No payments in queue to process.");
       endCronjobLog(); // ✅ END LOG
      return;
    }

    for (const queueItem of queueItems) {
      const payment = queueItem.paymentId;
      if (!payment) continue;

      // Hard stop if already transferred (prevents double)
      if (payment.status === "transferred" || payment.transferId || queueItem.status === "transferred" || queueItem.transferId) {
        // keep queue consistent
        if (queueItem.status !== "transferred") {
          queueItem.status = "transferred";
          queueItem.transferId = payment.transferId || queueItem.transferId;
          queueItem.transferredAt = queueItem.transferredAt || new Date();
          queueItem.lastCheckedAt = new Date();
          await queueItem.save();
        }
        continue;
      }

      const provider = await Provider.findById(payment.providerId);
      if (!provider?.stripeAccountId) continue;

      try {
        queueItem.lastCheckedAt = new Date();

       
        const needsAvailabilityRefresh =
          !queueItem.availableOn ||
          ((queueItem.status === "pending" || queueItem.status === "failed") && queueItem.availableOn <= now);

        if (needsAvailabilityRefresh) {
          const { available, availableOn } = await getAvailabilityByChargeId(payment.chargeId);

          // Sync availableOn to Payment + Queue
          if (availableOn) {
            const paymentNeedsUpdate =
              !payment.availableOn || payment.availableOn.getTime() !== availableOn.getTime();

            if (paymentNeedsUpdate) {
              payment.availableOn = availableOn;
              // keep a meaningful status
              if (payment.status !== "transferred") {
                payment.status = available ? "available" : "succeeded_pending_availability";
              }
              await payment.save();
            }

            queueItem.availableOn = availableOn;
          }

          queueItem.status = available ? "ready_to_transfer" : "pending";
          queueItem.lastError = undefined; // optional: clear old errors once it re-checks ok
          await queueItem.save();

          // If still not available, stop here
          if (!available || (queueItem.availableOn && queueItem.availableOn > now)) continue;
        }

        // If not marked ready, don't transfer
        if (queueItem.status !== "ready_to_transfer") continue;

        // Transfer
        queueItem.status = "transfer_initiated";
        await queueItem.save();

        const transfer = await stripe.transfers.create(
          {
            amount: payment.providerReceivedInCents,
            currency: payment.currency,
            destination: provider.stripeAccountId,
            source_transaction: payment.chargeId,
            metadata: {
              paymentId: payment._id.toString(),
              requestId: payment.requestId.toString(),
              providerId: provider._id.toString(),
            },
          },
          {
            idempotencyKey: `transfer_${payment._id.toString()}`,
          }
        );

        // Mark success
        queueItem.transferId = transfer.id;
        queueItem.status = "transferred";
        queueItem.transferredAt = new Date();
        queueItem.lastCheckedAt = new Date();
        await queueItem.save();

        payment.status = "transferred";
        payment.transferId = transfer.id;
        await payment.save();


      const bid = await Bid.findById(payment.bidId);

      bid.status="transferred";
      await bid.save();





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

        

        console.log(`Successfully transferred ${payment.providerReceivedInCents / 100} ${payment.currency} to provider ${provider._id}`);
        
        // ✅ SUCCESS LOG
        logQueueItem({
          queueItem,
          successMessage: "Transfer completed successfully",
        });
      } catch (err) {
        console.error(`Transfer failed for payment ${payment._id}:`, err.message);

        queueItem.status = "failed";
        queueItem.retryCount = (queueItem.retryCount || 0) + 1;
        queueItem.lastError = err.message;
        queueItem.lastCheckedAt = new Date();
        await queueItem.save();

         // ✅ FAILURE LOG
        logQueueItem({
          queueItem,
          error: {
            message: err.message,
            stack: err?.stack,
          },
        });
      }
    }

    console.log("Cronjob finished processing transfers.");
  } catch (err) {
    console.error("Error in runTransfers():", err);
     // Optional: log unexpected cron-level failure
    logQueueItem({
      queueItem: { cronjob: "runTransfers" },
      error: {
        message: err.message,
        stack: err?.stack,
      },
    });
  }finally {
    endCronjobLog(); // ✅ ALWAYS CLOSE LOG
  }
};


export default runTransfers;