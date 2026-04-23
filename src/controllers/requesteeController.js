import Request from "../models/Request.js";
import Bid from "../models/Bid.js";
import Requestee from "../models/Requestee.js";
import Payment from "../models/Payment.js";
import { config } from "../config/env.js";
import Stripe from "stripe";
import Archive from "../models/Archive.js";
import { generateReqId } from "../utils/idgenerator.js";
import { sendToProvider } from "../services/pushNotificationService.js";
import Notification from "../models/Notification.js";

const stripe = new Stripe(config.stripe.secretKey);

// Create request (Requestee)
export const createRequest = async (req, res) => {
  try {
    const {
      title,
      description, // Optional
      budget, // Budget in dollars
      currency = "usd",
      peopleCount,
      date,
      location,
      address,
    } = req.body;

    // Basic required fields check (excluding optional fields like description)
    if (
      !title ||
      !budget ||
      !peopleCount ||
      !date ||
      !location?.lng ||
      !location?.lat ||
      !address
    ) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    // Convert budget to cents
    const budgetCents = Math.round(Number(budget) * 100);

    const REQ_ID = generateReqId();
    // Build request data
    const requestData = {
      REQ_ID,
      title,
      budgetCents,
      budgetDollars: Number(budget),
      numPeople: peopleCount,
      currency,
      date,
      address,
      location: {
        type: "Point",
        coordinates: [location.lng, location.lat],
      },
      requesteeId: req.user._id,
      status: "open",
    };

    // Only include description if it exists
    if (description) {
      requestData.description = description;
    }

    // Create and save the request
    const request = new Request(requestData);
    await request.save();

    res.status(201).json(request);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Get My Requests (with search, sorting, and deep populate)
export const getMyRequests = async (req, res) => {
  try {
    const { search = "", sort = "latest" } = req.query;

    const query = {
      requesteeId: req.user._id,
      isDeleted: false,
    };

    // Search
    if (search.trim() !== "") {
      query.$or = [
        { title: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
      ];
    }

    // Sorting
    let sortOption = { createdAt: -1 };
    if (sort === "oldest") sortOption = { createdAt: 1 };

    const requests = await Request.find(query)
      .sort(sortOption)
      .populate("requesteeId", "name")
      .populate({
        path: "acceptedBidId",
        select: "BID_ID amountDollars amountCents providerId status",
        populate: {
          path: "providerId",
          select: "name phoneNumber companyName address",
        },
      });

    const formattedRequests = requests.map((reqItem) => {
      const reqObj = reqItem.toObject();

      if (
        reqObj.acceptedBidId &&
        reqObj.acceptedBidId.providerId
      ) {
        const provider = reqObj.acceptedBidId.providerId;

        reqObj.providerName = provider.name;
      }

      return reqObj;
    });

    res.json(formattedRequests);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// get bids for my request
export const getBidsForRequest = async (req, res) => {
  try {
    const { requestId } = req.params;

    // Verify the request belongs to the current user
    const request = await Request.findOne({
      _id: requestId,
      requesteeId: req.user._id,
      isDeleted: false,
    });
    if (!request) {
      return res
        .status(403)
        .json({ error: "Not authorized to view this request's bids" });
    }

    // Find bids and sort newest first
    const bids = await Bid.find({ requestId, isDeleted: false })
      .sort({ createdAt: -1 }) // newest bids first
      .populate(
        "providerId",
        "name companyName profilePicture description location address"
      )
      .populate({
        path: "requestId",
        populate: { path: "requesteeId", select: "name companyName address" },

      });

    // Commission rate (platform fee %)
    // const platformFee = Number(config.platformFee || 6.5);

    const platformFeePercent = Number(config.platformFee || 6.5);

    const bidsWithPaymentDetails = bids.map((bid) => {
      const bidAmountCents = bid.amountCents || 0;

      // Platform fee in cents
      const platformFeeCents = Math.round(bidAmountCents * (platformFeePercent / 100));

      // Total requestee pays in cents
      const requesteePaidCents = Math.round(bidAmountCents + platformFeeCents);

      // Convert to dollars
      const bidAmountUsd = (bidAmountCents / 100).toFixed(2);
      const platformFeeUsd = (platformFeeCents / 100).toFixed(2);
      const requesteePaidUsd = (requesteePaidCents / 100).toFixed(2);

      return {
        ...bid.toObject(),
        bidAmountCents,
        platformFeeCents,
        requesteePaidCents,
        bidAmountUsd,
        platformFeeUsd,
        requesteePaidUsd,
      };
    });


    // Add commission to every bid
    // const bidsWithCommission = bids.map((bid) => {
    //   const grossCents = bid.amountCents || 0;
    //   const commissionUsd = Number(
    //     ((grossCents * platformFee) / 100).toFixed(2) // keep 2 decimals
    //   );
    //   return {
    //     ...bid.toObject(),          // convert mongoose doc to plain object
    //     platformFeeCents: commissionUsd,   // ONLY platform fee
    //   };
    // });

    res.json(bidsWithPaymentDetails);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

//OLD ACCEPTBID WITHOUT STRIPE
// accept a bid
// export const acceptBid = async (req, res) => {
//   try {
//     const { bidId } = req.params;
//     const bid = await Bid.findById(bidId).populate("requestId");
//     if (!bid) return res.status(404).json({ error: "Bid not found" });

//     if (bid.requestId.createdBy.toString() !== req.user._id.toString()) {
//       return res.status(403).json({ error: "Not authorized" });
//     }

//     // update request status
//     await Request.findByIdAndUpdate(bid.requestId._id, { status: "fulfilled" });

//     // accept chosen bid
//     bid.status = "accepted";
//     await bid.save();

//     // reject others
//     await Bid.updateMany(
//       { requestId: bid.requestId._id, _id: { $ne: bidId } },
//       { $set: { status: "rejected" } }
//     );

//     res.json({ message: "Bid accepted", bid });
//   } catch (err) {
//     res.status(500).json({ error: err.message });
//   }
// };
export const acceptBid = async (req, res) => {
  try {
    const { bidId } = req.params;

    // Find the bid and populate the related request
    const bid = await Bid.findById(bidId).populate("requestId");
    if (!bid) return res.status(404).json({ error: "Bid not found" });

    // Ensure the logged-in user owns the request
    if (bid.requestId.requesteeId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: "Not authorized" });
    }

    // Ensure the request is still open
    if (bid.requestId.status !== "open") {
      return res.status(409).json({
        error: `Request is not open (current status: ${bid.requestId.status})`,
      });
    }


    const platformFeePercent = Number(config.platformFee || 6.5);
    const stripePercent = Number(config.stripePercent || 2.9);
    const stripeFixed = Number(config.stripeFixed || 0.30);
    // const grossCents = bid.amountCents;
    // const platformFeeCents = Math.round(grossCents * platformFee);
    // const providerReceivedInCents = grossCents - platformFeeCents;
    // const totalEarningsCents = grossCents + platformFeeCents;

    const bidAmountInCents = bid.amountCents;

    // 1. Platform fee
    const platformFeeInCents = bidAmountInCents * (platformFeePercent / 100);

    // 2. Total requestee pays and it is rounded off means no decimal points bcz stripe does not allow decimal point
    const requesteePaidInCents = Math.round(bidAmountInCents + platformFeeInCents);


    // 3. Stripe fee
    const stripeFeeInCents = requesteePaidInCents * (stripePercent / 100) + stripeFixed;


    // 4. Amount after Stripe
    // const receive  = requesteePaidInCents - stripeFeeInCents;

    const providerSideStipeFeeDeduction = platformFeeInCents - stripeFeeInCents;


    // 5. Provider receives and it is rounded off means no decimal points bcz stripe does not allow decimal point
    const providerReceivedInCents = Math.round(bidAmountInCents - providerSideStipeFeeDeduction);







    // 6. Platform earns
    const platformEarnedInCents = providerSideStipeFeeDeduction * 2;


    // console.log({ bidAmountInCents, stripeFee, receive, providerReceivedInCents, platformEarnedInCents });


    // Create Stripe Checkout session
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: bid.currency,
            product_data: { name: `Bid for: ${bid.requestId.title}` },
            unit_amount: requesteePaidInCents,
          },
          quantity: 1,
        },
      ],
      metadata: {
        requestId: bid.requestId._id.toString(),
        bidId: bid._id.toString(),
      },
      // success_url: `${config.clientUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      // cancel_url: `${config.clientUrl}/checkout/cancel`,
      success_url: `${config.clientUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${config.clientUrl}/checkout/cancel`,
    });



    await Payment.create({
      requestId: bid.requestId._id,
      bidId: bid._id,
      providerId: bid.providerId,
      paymentIntentId: "pending",
      checkoutSessionId: session.id,
      currency: bid.currency,
      bidAmountInCents: bidAmountInCents,

      stripeFeeInCents: stripeFeeInCents,
      // platform fee also includes stipe fees
      platformFeeInCents: platformFeeInCents,
      requesteePaidInCents: requesteePaidInCents,
      providerReceivedInCents: providerReceivedInCents,
      platformEarnedInCents: platformEarnedInCents,

      // commissionRateSnapshot: commissionRate,
      // commissionCents,
      // netCents,
      status: "checkout_created",
    });

    // ✅ No status changes here — wait for Stripe webhook

    res.json({
      success: true,
      checkoutUrl: session.url,
      sessionId: session.id,
      ids: {
        bidId: bid.BID_ID,
        requestId: bid.requestId.REQ_ID,
        mongoBidId: bid._id,
        mongoRequestId: bid.requestId._id,
      },
      amount: {
        gross: bid.amountCents,
        currency: bid.currency,
      },
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
};

//uploading the profile picture for requestee

export const uploadProfilePicture = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    req.user.profilePicture = `/uploads/${req.file.filename}`;
    await req.user.save();

    res.json({
      message: "Profile picture uploaded",
      profilePicture: req.user.profilePicture,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const requesteeId = req.user._id;

    const { name, phoneNumber } = req.body;

    const updateData = {};

    if (name) updateData.name = name;
    if (phoneNumber) updateData.phoneNumber = phoneNumber;
    if (req.file) updateData.profilePicture = `/uploads/${req.file.filename}`;

    const updatedRequestee = await Requestee.findByIdAndUpdate(
      requesteeId,
      { $set: updateData },
      { new: true }
    ).select("-passwordHash");

    res.status(200).json({
      message: "Profile updated successfully",
      user: updatedRequestee,
    });
  } catch (error) {
    console.error("Update requestee profile error:", error);
    res.status(500).json({ error: "Server error while updating profile" });
  }
};
export const getRequesteeProfile = async (req, res) => {
  try {
    const requesteeId = req.user._id;

    const requestee = await Requestee.findById(requesteeId).select(
      "-passwordHash -verification.otpHash"
    );

    if (!requestee) {
      return res.status(404).json({ error: "Requestee not found" });
    }

    res.status(200).json({ requestee });
  } catch (error) {
    console.error("Error fetching requestee profile:", error);
    res.status(500).json({ error: "Server error while fetching profile" });
  }
};
// delete the requestee account
export const deleteMyAccountRequestee = async (req, res) => {
  try {
    const requesteeId = req.user._id;

    // 1. Check for active requests in "awarded", or "delivered"
    const activeRequests = await Request.find({
      requesteeId,
      status: { $in: ["awarded"] },
    });

    if (activeRequests.length > 0) {
      return res.status(400).json({
        error:
          "You must complete or cancel your active requests before deleting your account",
      });
    }

    // 2. Soft delete the requestee
    const requestee = await Requestee.findByIdAndUpdate(
      requesteeId,
      { isDeleted: true },
      { new: true }
    );

    if (!requestee) {
      return res.status(404).json({ error: "Requestee not found" });
    }

    // 3. Archive the requestee
    await Archive.create({
      modelType: "Requestee",
      originalId: requestee._id,
      data: requestee.toObject(),
      deletedAt: new Date(),
      deletedBy: req.user._id,
    });

    // 4. Soft delete all requests
    await Request.updateMany({ requesteeId }, { isDeleted: true });

    // 5. Archive requests and their related bids
    // const requests = await Request.find({ requesteeId });
    // const requestArchiveOps = [];
    // const bidArchiveOps = [];

    // for (const request of requests) {
    //   // Archive request
    //   // requestArchiveOps.push({
    //   //   modelType: "Request",
    //   //   originalId: request._id,
    //   //   data: request.toObject(),
    //   //   deletedAt: new Date(),
    //   //   deletedBy: req.user._id,
    //   // });

    //   // Find bids for this request
    //   // const bids = await Bid.find({ requestId: request._id });
    //   // for (const bid of bids) {
    //   //   bidArchiveOps.push({
    //   //     modelType: "Bid",
    //   //     originalId: bid._id,
    //   //     data: bid.toObject(),
    //   //     deletedAt: new Date(),
    //   //     deletedBy: req.user._id,
    //   //   });
    //   // }

    //   // Soft delete bids
    //   // await Bid.updateMany({ requestId: request._id }, { isDeleted: true });
    // }

    // if (requestArchiveOps.length > 0)
    //   await Archive.insertMany(requestArchiveOps);
    // if (bidArchiveOps.length > 0) await Archive.insertMany(bidArchiveOps);

    res.json({
      message:
        "Your account has been deleted successfully",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
};


export const deleteMyRequest = async (req, res) => {
  try {
    const { requestId } = req.params;

    //  1. Find request (ownership + not deleted)
    const request = await Request.findOne({
      _id: requestId,
      requesteeId: req.user._id,
      isDeleted: false,
    });

    if (!request) {
      return res.status(404).json({ error: "Request not found" });
    }

    //  2. Status check (only OPEN requests)
    if (request.status !== "open") {
      return res.status(400).json({
        error: "Only Active requests can be deleted",
      });
    }

    //  3. Soft delete request
    request.isDeleted = true;
    request.deletedAt = new Date();
    request.deletedBy = req.user._id;
    await request.save();

    //  4. Fetch bids BEFORE deletion (for notifications)
    const bids = await Bid.find({
      requestId,
      isDeleted: false,
    });

    //  5. Soft delete all related bids
    await Bid.updateMany(
      { requestId },
      {
        $set: {
          isDeleted: true,
          deletedReason: "request_deleted",
        },
      }
    );

    //  6. Notify UNIQUE providers (push + DB)
    const uniqueProviderIds = [
      ...new Set(bids.map((bid) => bid.providerId.toString())),
    ];

    for (const providerId of uniqueProviderIds) {

      try {
        await sendToProvider({
          accountId: providerId,
          title: "Request Deleted",
          messageBody: `The request "${request.title}" has been deleted by the Customer.`,
          type: "request_deleted",
          extraData: { requestId: request._id.toString() },
        });

      } catch (err) {
        console.log(
          `Failed to send/store notification to provider ${providerId}:`,
          err
        );
      }
    }


    //  7. Response
    return res.json({
      message: "Request deleted successfully",
    });
  } catch (err) {
    console.error("Delete request failed:", err);
    return res.status(500).json({ error: err.message });
  }
};


// Edit request (Requestee)
export const editRequest = async (req, res) => {
  try {
    const { requestId } = req.params;
    const {
      title,
      description,
      budget,
      peopleCount,
      date,
      location,
      address,
    } = req.body;

    //  Find request
    const request = await Request.findOne({
      _id: requestId,
      requesteeId: req.user._id,
      isDeleted: { $ne: true },
    });

    if (!request) {
      return res.status(404).json({
        error: "Request not found",
      });
    }

    // Check if request already has bids
    const hasBids = await Bid.exists({
      requestId: request._id,
      isDeleted: { $ne: true },
    });

    if (hasBids) {
      return res.status(400).json({
        error: "You cannot edit this request because it already has bids",
      });
    }

    //  Optional: Only allow editing when open
    if (request.status !== "open") {
      return res.status(400).json({
        error: "Only open requests can be edited",
      });
    }

    //  Update allowed fields only
    if (title) request.title = title;
    if (description !== undefined) request.description = description;

    if (budget) {
      request.budgetDollars = Number(budget);
      request.budgetCents = Math.round(Number(budget) * 100);
    }

    if (peopleCount) request.numPeople = peopleCount;
    if (date) request.date = date;
    if (address) request.address = address;

    if (location?.lng && location?.lat) {
      request.location = {
        type: "Point",
        coordinates: [location.lng, location.lat],
      };
    }

    await request.save();

    res.status(200).json({
      message: "Request updated successfully",
      request,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

