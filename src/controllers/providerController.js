import Request from "../models/Request.js";
import Bid from "../models/Bid.js";
import Provider from "../models/Provider.js";
import Archive from "../models/Archive.js";
import { sendToRequestee } from "../services/pushNotificationService.js";
import { generateBidId } from "../utils/idgenerator.js";
import Notification from "../models/Notification.js";
// loggin the location of the provider in the schema
export const updateProviderLocation = async (req, res) => {
  try {
    const providerId = req.user._id; // Assume extracted from auth middleware
    const { lat, lng } = req.body;

    if (!lat || !lng) {
      return res.status(400).json({ error: "Latitude and longitude are required" });
    }

    const provider = await Provider.findById(providerId);
    if (!provider) {
      return res.status(404).json({ error: "Provider not found" });
    }

    provider.location = {
      type: "Point",
      coordinates: [lng, lat]
    };

    await provider.save();

    return res.json({ message: "Location updated successfully" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message });
  }
};




export const getAllRequests = async (req, res) => {
  try {
    const provider = req.user;

    if (!provider.location || !provider.location.coordinates) {
      return res.status(400).json({ error: "Provider has no location set" });
    }

    // Get query params for searching and sorting
    const { search, sort } = req.query;

    // Build the MongoDB query object
    const query = {
      status: "open",
      isDeleted: { $ne: true },
      location: {
        $near: {
          $geometry: {
            type: "Point",
            coordinates: provider.location.coordinates,
          },
          $maxDistance: 48280, // 30 miles in meters
        },
      },
    };

    // If search query exists, add it to the query
    if (search) {
      // Assuming you want to search by request title or description
      query.$or = [
        { title: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
      ];
    }

    // Determine sort order
    let sortOption = { createdAt: -1 }; // default: newest first
    if (sort === "oldest") {
      sortOption = { createdAt: 1 };
    } else if (sort === "earliest") {
      sortOption = { createdAt: 1 }; // earliest = oldest createdAt
    }

    // const requests = await Request.find(query)
    //   .sort(sortOption)
    //   .populate({
    //     path: "requesteeId",
    //     select: "name company",
    //     match: { isDeleted: { $ne: true } }, // exclude deleted requestees
    //   });


    const requests = await Request.find({
      ...query,
      isDeleted: { $ne: true }   // or isDeleted: false
    })
      .sort(sortOption)
      .populate({
        path: "requesteeId",
        select: "name company",
        match: { isDeleted: { $ne: true } }
      });

    // Filter out requests whose requestee was soft-deleted
    const filteredRequests = requests.filter((r) => r.requesteeId != null);

    res.json(filteredRequests);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


export const placeBid = async (req, res) => {
  try {
    const { requestId, amount, currency = "usd", description } = req.body;

    // Check if provider already bid
    const existingBid = await Bid.findOne({
      requestId,
      providerId: req.user._id,
    });

    if (existingBid) {
      return res.status(400).json({
        error: "You have already placed a bid on this request.",
      });
    }

    // Convert dollars → cents
    const amountCents = Math.round(Number(amount ?? 0) * 100);


    const BID_ID = generateBidId();

    const bid = await Bid.create({
      BID_ID,
      requestId,
      providerId: req.user._id,
      amountCents,
      amountDollars: Number(amount ?? 0),
      currency,
      description,
      attachment: req.file ? `/uploads/${req.file.filename}` : null,
      status: "proposed",
    });

    // --- Find request owner ---
    const request = await Request.findOne({
      _id: requestId,
      status: "open",
      isDeleted: false,
    }).select("requesteeId title");

    if (!request) {
      return res.status(400).json({
        error: "This request is no longer available for bidding.",
      });
    }

    if (request?.requesteeId) {
      // --- 1. Send Push Notification ---
      await sendToRequestee({
        accountId: request.requesteeId,
        title: "New Bid Received!",
        messageBody: `Your request "${request.title}" received a new bid of ${currency.toUpperCase()} ${amount}.`,
        type: "new_bid",
        extraData: { bidId: bid._id.toString(), requestId: requestId.toString() },
      });

      // --- 2. Save Notification to DB ---
      await Notification.create({
        userId: request.requesteeId,
        role: "requestee",
        title: "New Bid Received!",
        body: `Your request "${request.title}" received a new bid of ${currency.toUpperCase()} ${amount}.`,
        type: "new_bid",
        extraData: {
          bidId: bid._id,
          requestId,
        },
      });
    }

    res.status(201).json(bid);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
};



export const getMyBids = async (req, res) => {
  try {
    const bids = await Bid.find({
      providerId: req.user._id,
      isDeleted: { $ne: true },
    })
      .sort({ createdAt: -1 })
      .populate({
        path: "requestId",
        select:
          "title budgetDollars date location status isDeleted numPeople userId address REQ_ID requesteeId",
        match: { isDeleted: { $ne: true } },
        populate: {
          path: "requesteeId",
          select: "name phoneNumber",
        },
      });

    const formattedBids = bids.map((bid) => {
      const bidObj = bid.toObject();

      if (bidObj.requestId && bidObj.requestId.requesteeId) {
        const requestee = bidObj.requestId.requesteeId;

        const allowedStatuses = [
          "paid",
          "delivered_pending_transfer",
          "transferred",
        ];

        const phoneNumber = allowedStatuses.includes(bidObj.status)
          ? requestee.phoneNumber
          : null;

        bidObj.customerName = requestee.name;

        bidObj.requestId.requesteeId = {
          name: requestee.name,
          phoneNumber,
        };
      }

      return bidObj;
    });

    res.json(formattedBids);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};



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


export const updateProviderProfile = async (req, res) => {
  try {
    const providerId = req.user._id;

    const {
      companyName,
      businessType,
      description,
      lat,
      lng,
      phoneNumber, // phoneNumber from req.body
      address
    } = req.body;

    const updateData = {};

    if (companyName) updateData.companyName = companyName;
    if (businessType) updateData.businessType = businessType;
    if (description) updateData.description = description;
    if (phoneNumber) updateData.phoneNumber = phoneNumber;
    if (address) updateData.address = address;

    if (req.file) {
      updateData.profilePicture = `/uploads/${req.file.filename}`;
    }

    if (lat && lng) {
      updateData.location = {
        type: "Point",
        coordinates: [parseFloat(lng), parseFloat(lat)],
      };
    }

    const updatedProvider = await Provider.findByIdAndUpdate(
      providerId,
      { $set: updateData },
      { new: true }
    ).select("-passwordHash");

    res.status(200).json({
      message: "Profile updated successfully",
      provider: updatedProvider,
    });
  } catch (error) {
    console.error("Update provider profile error:", error);
    res.status(500).json({ error: "Server error while updating profile" });
  }
};

export const getProviderProfile = async (req, res) => {
  try {
    const providerId = req.user._id;

    const provider = await Provider.findById(providerId).select(
      "-passwordHash -verification.otpHash" // exclude password/otp
    );

    if (!provider) {
      return res.status(404).json({ error: "Provider not found" });
    }

    res.status(200).json({ provider });
  } catch (error) {
    console.error("Error fetching provider profile:", error);
    res.status(500).json({ error: "Server error while fetching profile" });
  }
};


export const deleteMyAccount = async (req, res) => {
  try {
    const providerId = req.user._id;

    // 1. Check for active bids
    const activeBids = await Bid.find({
      providerId,
      status: {
        $in: [
          // "accepted_pending_checkout",
          // "rejected",
          "paid",
          "delivered_pending_transfer",
          // "transferred"
        ]
      }
    });

    if (activeBids.length > 0) {
      return res.status(400).json({
        error: "You must complete your active bids before deleting your account"
      });
    }

    // 2. Soft delete provider
    const provider = await Provider.findByIdAndUpdate(
      providerId,
      { isDeleted: true },
      { new: true }
    );

    if (!provider) return res.status(404).json({ error: "Provider not found" });

    // 3. Archive provider
    await Archive.create({
      modelType: "Provider",
      originalId: provider._id,
      data: provider.toObject(),
      deletedAt: new Date(),
      deletedBy: req.user._id
    });

    // 4. Soft delete related bids
    await Bid.updateMany({ providerId }, { isDeleted: true });

    // 5. Archive the bids
    // const providerBids = await Bid.find({ providerId });
    // const archiveOps = providerBids.map(bid => ({
    //   modelType: "Bid",
    //   originalId: bid._id,
    //   data: bid.toObject(),
    //   deletedAt: new Date(),
    //   deletedBy: req.user._id
    // }));

    // if (archiveOps.length > 0) await Archive.insertMany(archiveOps);

    res.json({ message: "Your account and associated bids have been deleted successfully" });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
};