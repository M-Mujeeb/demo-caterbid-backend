// src/controllers/adminController.js
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import SuperAdmin from "../models/SuperAdmin.js";
import Requestee from "../models/Requestee.js";
import Provider from "../models/Provider.js";
import Request from "../models/Request.js";
import Bid from "../models/Bid.js";
import Archive from "../models/Archive.js";
import { sendMail } from "../utils/mailer.js";
import { stripe } from "../config/stripe.js";
import WebhookError from "../models/WebhookError.js";
import SupportTicket from "../models/SupportTicket.js";
import SupportTicketMessage from "../models/SupportTicketMessage.js";
import { sendPushToAccount } from "../services/pushNotificationService.js";
// import { handleStripeWebhook } from "../webhooks/stripeWebhook.js"; // reuse your main webhook function
// --- helpers ---
const softActive = { isDeleted: { $ne: true } };

const parseDateRange = ({ start, end }) => {
  let gte = start ? new Date(start) : null;
  let lte = end ? new Date(end) : null;
  if (lte) lte = new Date(Date.UTC(lte.getUTCFullYear(), lte.getUTCMonth(), lte.getUTCDate(), 23, 59, 59, 999));
  return { gte, lte };
};

const rxSafe = (s) =>
  s ? new RegExp(String(s).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;

const num = (v, d = undefined) => (v === undefined ? d : Number(v));


const parseRange = (range) => {
  const now = new Date();
  if (range === "7d") return { gte: new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000), lte: now }; // include today
  if (range === "30d") return { gte: new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000), lte: now }; // include today
  return { gte: null, lte: now }; // all-time
};


// Fill a YYYY-MM-DD series; rows = [{ _id: "YYYY-MM-DD", count }]
const fillDailySeries = (rows, start, end) => {
  const byDate = new Map(rows.map(r => [r._id, r.count]));
  const labels = [];
  const data = [];

  const startUTC = new Date(Date.UTC(
    (start ? start : new Date(0)).getUTCFullYear(),
    (start ? start : new Date(0)).getUTCMonth(),
    (start ? start : new Date(0)).getUTCDate()
  ));
  const endUTC = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));

  for (let d = new Date(startUTC); d <= endUTC; d.setUTCDate(d.getUTCDate() + 1)) {
    const key = d.toISOString().slice(0, 10);
    labels.push(key);
    data.push(byDate.get(key) ?? 0);
  }
  return { labels, data };
};

// Mongo pipeline to count daily signups (excluding soft-deleted)
const dailySignupAgg = ({ from, to }) => {
  const match = { isDeleted: { $ne: true } };
  if (from) match.createdAt = { ...(match.createdAt || {}), $gte: from };
  if (to) match.createdAt = { ...(match.createdAt || {}), $lte: to };

  return [
    { $match: match },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
        count: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ];
};



// token generator includes model for auth middleware
const generateToken = (id, model) => {
  return jwt.sign({ id, model }, process.env.JWT_SECRET, { expiresIn: "30d" });
};

// Admin login
export const loginAdmin = async (req, res) => {
  try {
    const { email, password } = req.body;

    const admin = await SuperAdmin.findOne({ email });
    if (!admin) return res.status(401).json({ error: "Invalid credentials" });

    const ok = await bcrypt.compare(password, admin.passwordHash);
    if (!ok) return res.status(401).json({ error: "Invalid credentials" });

    res.json({
      _id: admin._id,
      email: admin.email,
      token: generateToken(admin._id, "SuperAdmin")
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Create Requestee (admin)
// export const createRequestee = async (req, res) => {
//   try {
//     const { email, name, phonenumber, company, department, password } = req.body;

//     const existing = await Requestee.findOne({ email });
//     if (existing) return res.status(400).json({ error: "Requestee already exists" });

//     // hash the admin-provided password
//     const passwordHash = await bcrypt.hash(password, 10);

//     const requestee = await Requestee.create({
//       name,
//       email,
//       phoneNumber: phonenumber,
//       company,
//       department,
//       passwordHash
//     });

//     // Send email to the requestee with the password they will use to login
//     try {
//       await sendMail({
//         to: email,
//         subject: "Your Requestee Account Credentials",
//         text: `Hi ${name || "there"},\n\nYour requestee account has been created.\n\nEmail: ${email}\nPassword: ${password}\n\nPlease log in and change your password after first login.`,
//         html: `
//           <div style="font-family:Arial,sans-serif;line-height:1.6">
//             <p>Hi ${name || "there"},</p>
//             <p>Your requestee account has been created.</p>
//             <p><b>Email:</b> ${email}<br/><b>Password:</b> ${password}</p>
//             <p>Please log in and change your password after first login.</p>
//           </div>
//         `
//       });
//     } catch (mailErr) {
//       // You can choose to still return 201 and include a warning
//       console.error("Email send failed for requestee:", email, mailErr?.message);
//     }

//     // Do NOT return the password in the API response
//     res.status(201).json({
//       requestee: {
//         _id: requestee._id,
//         name: requestee.name,
//         email: requestee.email,
//         phoneNumber: requestee.phoneNumber,
//         company: requestee.company,
//         department: requestee.department,
//         createdAt: requestee.createdAt
//       },
//       message: "Requestee created and credentials emailed."
//     });
//   } catch (err) {
//     res.status(400).json({ error: err.message });
//   }
// };

export const listRequestees = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const { search, isverified, order = 'desc', deleted = 'false' } = req.query;

    let filter = {};

    // Handle deletion filter
    if (deleted === 'true') filter.isDeleted = true;
    else if (deleted === 'false') filter.isDeleted = { $ne: true }; // not deleted
    // else 'all' -> no filter

    // Handle verification filter
    if (isverified === 'true' || isverified === 'false') {
      filter.isverified = isverified === 'true';
    }

    // Handle search
    if (search) {
      const searchRegex = new RegExp(search, 'i');
      filter.$or = [
        { name: searchRegex },
        { email: searchRegex },
        { company: searchRegex }
      ];
    }

    const sortOrder = order === 'asc' ? 1 : -1;

    const [requestees, totalCount] = await Promise.all([
      Requestee.find(filter)
        .skip(skip)
        .limit(limit)
        .select("-passwordHash")
        .sort({ createdAt: sortOrder }),
      Requestee.countDocuments(filter)
    ]);

    res.json({
      data: requestees,
      pagination: {
        totalCount,
        currentPage: page,
        totalPages: Math.ceil(totalCount / limit)
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};



export const listProviders = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const { search, isverified, order = 'desc', deleted = 'false' } = req.query;

    let filter = {};

    // Handle deletion filter
    if (deleted === 'true') filter.isDeleted = true;
    else if (deleted === 'false') filter.isDeleted = { $ne: true };

    // Handle verification filter
    if (isverified === 'true' || isverified === 'false') {
      filter.isverified = isverified === 'true';
    }

    // Handle search
    if (search) {
      const searchRegex = new RegExp(search, 'i');
      filter.$or = [
        { name: searchRegex },
        { email: searchRegex },
        { companyName: searchRegex }
      ];
    }

    const sortOrder = order === 'asc' ? 1 : -1;

    const [providers, totalCount] = await Promise.all([
      Provider.find(filter)
        .skip(skip)
        .limit(limit)
        .select("-passwordHash")
        .sort({ createdAt: sortOrder }),
      Provider.countDocuments(filter)
    ]);

    res.json({
      data: providers,
      pagination: {
        totalCount,
        currentPage: page,
        totalPages: Math.ceil(totalCount / limit)
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


// Update requestee (previously updateProducer)
export const updateRequestee = async (req, res) => {
  try {
    const { id } = req.params;
    const update = { ...req.body };
    delete update.passwordHash;

    const requestee = await Requestee.findByIdAndUpdate(id, update, { new: true, runValidators: true }).select("-passwordHash");
    if (!requestee) return res.status(404).json({ error: "Requestee not found" });
    res.json(requestee);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

export const deleteRequestee = async (req, res) => {
  try {
    const { id } = req.params;

    // Find requestee
    const requestee = await Requestee.findById(id);
    if (!requestee) return res.status(404).json({ error: "Requestee not found" });
    // Find all requests and related bids
    const requests = await Request.find({ requesteeId: requestee._id });
    const requestIds = requests.map(r => r._id);
    const bids = await Bid.find({ requestId: { $in: requestIds } });

    // Archive requestee, requests, bids
    const archiveEntries = [
      {
        modelType: "Requestee",
        originalId: requestee._id,
        data: requestee.toObject(),
        deletedBy: req.user._id,
        deletedAt: new Date(),
      },
      ...requests.map(r => ({
        modelType: "Request",
        originalId: r._id,
        data: r.toObject(),
        deletedBy: req.user._id,
        deletedAt: new Date(),
      })),
      ...bids.map(b => ({
        modelType: "Bid",
        originalId: b._id,
        data: b.toObject(),
        deletedBy: req.user._id,
        deletedAt: new Date(),
      })),
    ];
    await Archive.insertMany(archiveEntries);

    // Soft delete requestee
    requestee.isDeleted = true;
    requestee.deletedAt = new Date();
    await requestee.save();

    // Soft delete related requests and bids
    if (requests.length > 0) {
      await Request.updateMany(
        { requesteeId: requestee._id },
        { isDeleted: true, deletedAt: new Date() }
      );
    }
    if (bids.length > 0) {
      await Bid.updateMany(
        { requestId: { $in: requestIds } },
        { isDeleted: true, deletedAt: new Date() }
      );
    }

    res.json({ message: "Requestee, related requests, and bids soft deleted and archived" });
  } catch (err) {
    console.error("Delete Requestee Error:", err);
    res.status(500).json({ error: err.message });
  }
};

// Update provider (previously updateCaterer), including GeoJSON conversion
export const updateProvider = async (req, res) => {
  try {
    const { id } = req.params;
    const update = { ...req.body };
    delete update.passwordHash;

    if (update.location?.lat != null && update.location?.lng != null) {
      update.location = {
        type: "Point",
        coordinates: [Number(update.location.lng), Number(update.location.lat)],
      };
    }

    const provider = await Provider.findByIdAndUpdate(id, update, { new: true, runValidators: true }).select("-passwordHash");
    if (!provider) return res.status(404).json({ error: "Provider not found" });
    res.json(provider);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// Delete provider + cascade bids (previously deleteCaterer)
export const deleteProvider = async (req, res) => {
  try {
    const { id } = req.params;
    const provider = await Provider.findById(id);
    if (!provider) {
      return res.status(404).json({ error: "Provider not found" });
    }

    // Find all bids made by this provider
    const bids = await Bid.find({ providerId: provider._id });

    // Archive provider
    const archiveEntries = [
      {
        modelType: "Provider",
        originalId: provider._id,
        data: provider.toObject(),
        deletedBy: req.user._id,
        deletedAt: new Date(),
      },
      // Archive all bids
      ...bids.map((b) => ({
        modelType: "Bid",
        originalId: b._id,
        data: b.toObject(),
        deletedBy: req.user._id,
        deletedAt: new Date(),
      })),
    ];
    await Archive.insertMany(archiveEntries);

    // Soft delete provider
    provider.isDeleted = true;
    provider.deletedAt = new Date();
    await provider.save();

    // Soft delete all bids
    if (bids.length > 0) {
      await Bid.updateMany(
        { providerId: provider._id },
        { isDeleted: true, deletedAt: new Date() }
      );
    }

    res.json({ message: "Provider and related bids soft deleted and archived" });
  } catch (err) {
    console.error("Delete Provider Error:", err);
    res.status(500).json({ error: err.message });
  }
};

export const listRequests = async (req, res) => {
  try {
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 10);
    const skip = (page - 1) * limit;

    const {
      search,
      status,                     // "open" | "awarded" | ...
      startDate, endDate,         // filters against `date` (event date)
      sortBy = "createdAt",       // "createdAt" | "budget"
      order = "desc",             // "asc" | "desc"
      deleted                     // optional query: "true" | "false"
    } = req.query;

    const andFilters = [];

    // Soft delete filter
    if (deleted === "true") andFilters.push({ isDeleted: true });
    else andFilters.push({ isDeleted: { $ne: true } }); // default: exclude deleted

    // status filter
    if (status && ["open", "awarded", "delivered", "cancelled"].includes(status)) {
      andFilters.push({ status });
    }

    // event date range filter
    if (startDate || endDate) {
      const r = {};
      if (startDate) r.$gte = new Date(startDate);
      if (endDate) r.$lte = new Date(endDate);
      andFilters.push({ date: r });
    }

    // search (title + requestee fields)
    let orSearch = null;
    if (search) {
      const rx = new RegExp(String(search), "i");
      const matchedRequestees = await Requestee.find({
        $or: [{ name: rx }, { email: rx }, { phoneNumber: rx }],
        isDeleted: { $ne: true } // exclude deleted requestees
      }).select("_id");
      const matchedIds = matchedRequestees.map(r => r._id);

      orSearch = [
        { title: rx },
        { requesteeId: { $in: matchedIds } },
      ];
    }

    const filter =
      andFilters.length && orSearch
        ? { $and: andFilters, $or: orSearch }
        : andFilters.length
          ? (andFilters.length === 1 ? andFilters[0] : { $and: andFilters })
          : orSearch
            ? { $or: orSearch }
            : {};

    // correct sort field
    const sortField = sortBy === "budget" ? "budgetCents" : "createdAt";
    const sortOrder = order === "asc" ? 1 : -1;
    const sortOptions = { [sortField]: sortOrder, _id: -1 }; // stable tie-break

    const [requests, totalCount] = await Promise.all([
      Request.find(filter)
        .populate("requesteeId", "name email phoneNumber")
        .sort(sortOptions)
        .skip(skip)
        .limit(limit),
      Request.countDocuments(filter),
    ]);

    res.json({
      data: requests,
      pagination: {
        totalCount,
        currentPage: page,
        totalPages: Math.ceil(totalCount / limit),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


// List bids (paginated)
export const listBids = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const [bids, totalCount] = await Promise.all([
      Bid.find()
        .populate("providerId", "name email phoneNumber")
        .populate("requestId", "title")
        .skip(skip)
        .limit(limit),
      Bid.countDocuments()
    ]);

    res.json({
      data: bids,
      pagination: { totalCount, currentPage: page, totalPages: Math.ceil(totalCount / limit) }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Update request
export const updateRequest = async (req, res) => {
  try {
    const request = await Request.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!request) return res.status(404).json({ error: "Request not found" });
    res.json(request);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};
export const getBidsForRequest = async (req, res) => {
  try {
    const { requestId } = req.params;

    const request = await Request.findById(requestId)
      .populate("requesteeId", "name email company");

    if (!request || request.isDeleted) {
      return res.status(404).json({ error: "Request not found" });
    }

    // Fetch only non-deleted bids
    const bids = await Bid.find({ requestId, isDeleted: { $ne: true } })
      .populate("providerId", "name email phoneNumber companyName")
      .sort({ createdAt: -1 });

    res.json({
      request,
      bids,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Soft delete request + related bids
export const deleteRequest = async (req, res) => {
  try {
    const { id } = req.params;

    const request = await Request.findById(id);
    if (!request) return res.status(404).json({ error: "Request not found" });

    // Soft delete related bids
    await Bid.updateMany(
      { requestId: request._id },
      { isDeleted: true, deletedAt: new Date() }
    );

    // Soft delete the request
    request.isDeleted = true;
    request.deletedAt = new Date();
    await request.save();

    res.json({ message: "Request and related bids soft deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


// Update bid
export const updateBid = async (req, res) => {
  try {
    const bid = await Bid.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!bid) return res.status(404).json({ error: "Bid not found" });
    res.json(bid);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// Soft delete bid
export const deleteBid = async (req, res) => {
  try {
    const bid = await Bid.findById(req.params.id);
    if (!bid) return res.status(404).json({ error: "Bid not found" });

    bid.isDeleted = true;
    bid.deletedAt = new Date();
    await bid.save();

    res.json({ message: "Bid soft deleted" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// GET /api/admin/counts
export const getCounts = async (req, res) => {
  try {
    // helper
    const activeFilter = { isDeleted: { $ne: true } };
    const deletedFilter = { isDeleted: true };

    const [
      // Requestees
      totalRequestees,
      activeRequestees,
      deletedRequestees,

      // Providers
      totalProviders,
      activeProviders,
      deletedProviders,

      // Requests
      totalRequests,
      activeRequests,
      deletedRequests,

      // Bids
      totalBids,
      activeBids,
      deletedBids,

      // Requests by status (active only)
      openRequests,
      awardedRequests,
      deliveredRequests,
      cancelledRequests,
    ] = await Promise.all([
      // Requestees
      Requestee.countDocuments({}),
      Requestee.countDocuments(activeFilter),
      Requestee.countDocuments(deletedFilter),

      // Providers
      Provider.countDocuments({}),
      Provider.countDocuments(activeFilter),
      Provider.countDocuments(deletedFilter),

      // Requests
      Request.countDocuments({}),
      Request.countDocuments(activeFilter),
      Request.countDocuments(deletedFilter),

      // Bids
      Bid.countDocuments({}),
      Bid.countDocuments(activeFilter),
      Bid.countDocuments(deletedFilter),

      // Request status breakdown (exclude soft-deleted)
      Request.countDocuments({ ...activeFilter, status: "open" }),
      Request.countDocuments({ ...activeFilter, status: "awarded" }),
      Request.countDocuments({ ...activeFilter, status: "delivered" }),
      Request.countDocuments({ ...activeFilter, status: "cancelled" }),
    ]);

    return res.json({
      requestees: { total: totalRequestees, active: activeRequestees, deleted: deletedRequestees },
      providers: { total: totalProviders, active: activeProviders, deleted: deletedProviders },
      requests: {
        total: totalRequests,
        active: activeRequests,
        deleted: deletedRequests,
        byStatus: {
          open: openRequests,
          awarded: awardedRequests,
          delivered: deliveredRequests,
          cancelled: cancelledRequests,
        },
      },
      bids: { total: totalBids, active: activeBids, deleted: deletedBids },
    });
  } catch (err) {
    console.error("getCounts error:", err);
    res.status(500).json({ error: err.message });
  }
};


//forgot password
const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    const admin = await SuperAdmin.findOne({ email });
    if (!admin) return res.status(404).json({ error: "Admin not found" });

    const otp = generateOTP();
    const otpHash = await bcrypt.hash(otp, 10);

    admin.verification.otpHash = otpHash;
    await admin.save();

    await sendMail({
      to: email,
      subject: "Your OTP for Password Reset",
      text: `Your OTP is ${otp}.`,
      html: `<p>Your OTP is <b>${otp}</b>.</p>`
    });

    res.json({ message: "OTP sent to your email" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

//verification of the otp
export const verifyOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    const admin = await SuperAdmin.findOne({ email });
    if (!admin || !admin.verification?.otpHash) {
      return res.status(400).json({ error: "OTP not set for this email" });
    }

    const isMatch = await bcrypt.compare(otp, admin.verification.otpHash);
    if (!isMatch) return res.status(400).json({ error: "Invalid OTP" });

    // Clear OTP so it can't be reused 
    admin.verification.otpHash = undefined;
    await admin.save();

    res.json({ message: "OTP verified", otpVerified: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


//reset password
export const resetPassword = async (req, res) => {
  try {
    const { email, newPassword } = req.body;

    const admin = await SuperAdmin.findOne({ email });
    if (!admin) return res.status(404).json({ error: "Admin not found" });

    // Make sure OTP was verified 
    if (admin.verification?.otpHash) {
      return res.status(400).json({ error: "OTP not verified yet" });
    }

    admin.passwordHash = await bcrypt.hash(newPassword, 10);
    await admin.save();

    res.json({ message: "Password reset successful" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};


//change password 
export const changePassword = async (req, res) => {
  try {
    const adminId = req.user.id;
    const { oldPassword, newPassword } = req.body;

    const admin = await SuperAdmin.findById(adminId);
    if (!admin) return res.status(404).json({ error: "Admin not found" });

    const isMatch = await bcrypt.compare(oldPassword, admin.passwordHash);
    if (!isMatch) return res.status(400).json({ error: "Incorrect old password" });

    admin.passwordHash = await bcrypt.hash(newPassword, 10);
    await admin.save();

    res.json({ message: "Password updated successfully" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
export const updateSuperAdminProfile = async (req, res) => {
  try {
    const superAdminId = req.user._id;
    const { name, email } = req.body;
    const picture = req.body.picture || req.file?.path; // handle picture if uploaded

    // Find the current super admin
    const superAdmin = await SuperAdmin.findById(superAdminId);
    if (!superAdmin) {
      return res.status(404).json({ error: "Super admin not found" });
    }

    // Update fields
    if (name) superAdmin.name = name;
    if (email) superAdmin.email = email;
    if (picture) superAdmin.picture = picture;

    // Save changes
    await superAdmin.save();

    res.status(200).json({
      message: "Profile updated successfully",
      superAdmin: {
        name: superAdmin.name,
        email: superAdmin.email,
        picture: superAdmin.picture,
      },
    });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getmyprofile = async (req, res) => {
  try {
    const admin = await SuperAdmin.findById(req.user.id)
      .select('name email picture')
      .lean();

    if (!admin) return res.status(404).json({ error: 'Admin not found' });

    res.json({
      _id: admin._id,
      name: admin.name,
      email: admin.email,
      picture: admin.picture,
      role: 'SuperAdmin',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getRevenueMetrics = async (req, res) => {
  try {
    const { range = "30d" } = req.query;
    const now = new Date();

    // Fetch the admin user from your DB using req.user.id
    const adminUser = await SuperAdmin.findById(req.user.id).select("createdAt").lean();
    if (!adminUser) {
      return res.status(404).json({ error: "Admin user not found" });
    }

    const adminCreated = new Date(adminUser.createdAt);

    // Determine gte/lte based on range
    let gte, lte;
    if (range === "7d") {
      gte = new Date(Math.max(now.getTime() - 6 * 24 * 60 * 60 * 1000, adminCreated.getTime()));
      lte = now;
    } else if (range === "30d") {
      gte = new Date(Math.max(now.getTime() - 29 * 24 * 60 * 60 * 1000, adminCreated.getTime()));
      lte = now;
    } else {
      // "all" range: from admin creation date
      gte = adminCreated;
      lte = now;
    }

    // Prepare daily buckets (UTC)
    const labels = [];
    const buckets = new Map();
    const startUTC = new Date(Date.UTC(gte.getUTCFullYear(), gte.getUTCMonth(), gte.getUTCDate()));
    const endUTC = new Date(Date.UTC(lte.getUTCFullYear(), lte.getUTCMonth(), lte.getUTCDate()));
    for (let d = new Date(startUTC); d <= endUTC; d.setUTCDate(d.getUTCDate() + 1)) {
      const key = d.toISOString().slice(0, 10);
      labels.push(key);
      buckets.set(key, 0);
    }

    // Stripe created filter -> epoch seconds
    const created = {
      gte: Math.floor(gte.getTime() / 1000),
      lte: Math.floor(lte.getTime() / 1000),
    };

    // Fetch and sum charges in range
    let totalInRange = 0;
    await stripe.charges.list({ limit: 100, status: "succeeded", created })
      .autoPagingEach(charge => {
        const net = (charge.amount || 0) - (charge.amount_refunded || 0);
        totalInRange += net;

        const key = new Date(charge.created * 1000).toISOString().slice(0, 10);
        if (buckets.has(key)) {
          buckets.set(key, buckets.get(key) + net);
        }
      });

    // Compute all-time total from adminCreated
    let totalAllTime = 0;
    await stripe.charges.list({ limit: 100, status: "succeeded", created: { gte: Math.floor(adminCreated.getTime() / 1000) } })
      .autoPagingEach(ch => {
        totalAllTime += (ch.amount || 0) - (ch.amount_refunded || 0);
      });

    const data = labels.map(k => buckets.get(k) || 0);

    res.json({
      range,
      currency: (process.env.METRICS_CURRENCY || process.env.STRIPE_DEFAULT_CURRENCY || "usd").toLowerCase(),
      series: { labels, data },
      totals: { inRangeCents: totalInRange, allTimeCents: totalAllTime },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
};


export const getSignupMetrics = async (req, res) => {
  try {
    const { model = "provider", range = "30d" } = req.query;

    const Model =
      model.toLowerCase() === "provider" ? Provider :
        model.toLowerCase() === "requestee" ? Requestee : null;

    if (!Model) return res.status(400).json({ error: "Invalid model" });

    const { gte, lte } = parseRange(range);

    // daily series (UTC)
    const rows = await Model.aggregate(dailySignupAgg({ from: gte, to: lte }));
    const filled = fillDailySeries(rows, gte ?? new Date(0), lte);

    // totals
    const [totalAllTime, totalInRange] = await Promise.all([
      Model.countDocuments({ isDeleted: { $ne: true } }),
      Model.countDocuments({
        isDeleted: { $ne: true },
        ...(gte ? { createdAt: { $gte: gte } } : {}),
        ...(lte ? { createdAt: { ...(gte ? { $gte: gte } : {}), $lte: lte } } : {})
      })
    ]);

    res.json({
      model: model.toLowerCase(),
      range,
      series: { labels: filled.labels, data: filled.data }, // daily counts
      totals: { inRange: totalInRange, allTime: totalAllTime }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
// GET /api/admin/reports/providers
export const getProviderReport = async (req, res) => {
  try {
    const {
      start, end, search,
      minAmount, maxAmount,
      sortBy = "revenue", order = "desc",
      page = 1, limit = 20,
    } = req.query;

    const { gte, lte } = parseDateRange({ start, end });
    const rx = rxSafe(search);
    const sortField =
      sortBy === "name" ? "provider.name" :
        sortBy === "bids" ? "bidsPlaced" :
          sortBy === "paidish" ? "bidsPaidish" :
            sortBy === "accepted" ? "acceptedCount" :
              "revenueCents";
    const sortOrder = order === "asc" ? 1 : -1;

    // Bids are the activity driver; filter by date here
    const matchBids = { ...softActive };
    if (gte || lte) matchBids.createdAt = { ...(gte ? { $gte: gte } : {}), ...(lte ? { $lte: lte } : {}) };

    const PAIDISH = ["paid", "delivered_pending_transfer", "transferred"];

    const pipeline = [
      { $match: matchBids },

      // join provider for identity + search
      {
        $lookup: {
          from: "providers",
          localField: "providerId",
          foreignField: "_id",
          as: "provider",
          pipeline: [{ $match: softActive }, { $project: { name: 1, email: 1, companyName: 1 } }]
        }
      },
      { $unwind: "$provider" },
      ...(rx ? [{
        $match: {
          $or: [
            { "provider.name": rx }, { "provider.email": rx }, { "provider.companyName": rx }
          ]
        }
      }] : []),

      // For acceptedCount we need to know if this provider owns the accepted bid of a request.
      // We'll compute it later by joining Requests and comparing acceptedBidId owner, but more
      // efficiently we can collect providerIds now and do a second stage facet.
      {
        $group: {
          _id: "$providerId",
          provider: { $first: "$provider" },
          bidsPlaced: { $sum: 1 },
          bidsPaidish: { $sum: { $cond: [{ $in: ["$status", PAIDISH] }, 1, 0] } },
          revenueCents: { $sum: { $cond: [{ $in: ["$status", PAIDISH] }, "$amountCents", 0] } },
        }
      },

      // min/max revenue filter
      ...(minAmount || maxAmount ? [{
        $match: {
          revenueCents: {
            ...(minAmount ? { $gte: num(minAmount) } : {}),
            ...(maxAmount ? { $lte: num(maxAmount) } : {}),
          }
        }
      }] : []),

      // Add acceptedCount by checking acceptedBidId ownership
      {
        $lookup: {
          from: "bids",
          let: { provider: "$_id" },
          as: "providerAcceptedBids",
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$providerId", "$$provider"] },
                    { $ne: ["$isDeleted", true] }
                  ]
                }
              }
            },
            { $project: { _id: 1 } }
          ]
        }
      },
      { $set: { acceptedBidIds: "$providerAcceptedBids._id" } },
      {
        $lookup: {
          from: "requests",
          let: { bidIds: "$acceptedBidIds" },
          as: "acceptedHits",
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $ne: ["$isDeleted", true] },
                    { $in: ["$acceptedBidId", "$$bidIds"] }
                  ]
                }
              }
            },
            { $project: { _id: 1 } }
          ]
        }
      },
      { $set: { acceptedCount: { $size: "$acceptedHits" } } },
      {
        $project: {
          _id: 0,
          providerId: "$_id",
          provider: 1,
          bidsPlaced: 1,
          bidsPaidish: 1,
          revenueCents: 1,
          acceptedCount: 1
        }
      },

      { $sort: { [sortField]: sortOrder, providerId: 1 } },

      {
        $facet: {
          rows: [
            { $skip: (num(page) - 1) * num(limit) },
            { $limit: num(limit) },
          ],
          meta: [{ $count: "total" }]
        }
      }
    ];

    const Bid = (await import("../models/Bid.js")).default;
    const [agg] = await Bid.aggregate(pipeline);
    const rows = agg?.rows ?? [];
    const total = agg?.meta?.[0]?.total ?? 0;

    res.json({
      filters: { start, end, search, minAmount, maxAmount },
      sort: { sortBy, order },
      pagination: { total, page: num(page), pages: Math.ceil(total / num(limit)) },
      data: rows
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// GET /api/admin/reports/requestees
export const getRequesteeReport = async (req, res) => {
  try {
    const {
      start, end, search,
      minAmount, maxAmount,
      sortBy = "spend", order = "desc",
      page = 1, limit = 20,
    } = req.query;

    const { gte, lte } = parseDateRange({ start, end });
    const rx = rxSafe(search);
    const sortField =
      sortBy === "name" ? "requestee.name" :
        sortBy === "requests" ? "requests" :
          sortBy === "awarded" ? "requestsAwarded" :
            sortBy === "bids" ? "bidsReceived" :
              "spendCents";
    const sortOrder = order === "asc" ? 1 : -1;

    const matchReq = { ...softActive };
    if (gte || lte) matchReq.createdAt = { ...(gte ? { $gte: gte } : {}), ...(lte ? { $lte: lte } : {}) };

    const pipeline = [
      { $match: matchReq },

      // requestee identity + search
      {
        $lookup: {
          from: "requestees",
          localField: "requesteeId",
          foreignField: "_id",
          as: "requestee",
          pipeline: [{ $match: softActive }, { $project: { name: 1, email: 1, company: 1 } }]
        }
      },
      { $unwind: "$requestee" },
      ...(rx ? [{
        $match: {
          $or: [
            { "requestee.name": rx }, { "requestee.email": rx }, { "requestee.company": rx }
          ]
        }
      }] : []),

      // bring accepted bid
      {
        $lookup: {
          from: "bids",
          localField: "acceptedBidId",
          foreignField: "_id",
          as: "acceptedBid",
          pipeline: [{ $match: softActive }, { $project: { amountCents: 1 } }]
        }
      },
      { $addFields: { acceptedBid: { $first: "$acceptedBid" } } },

      // bring # of bids received
      {
        $lookup: {
          from: "bids",
          localField: "_id",
          foreignField: "requestId",
          as: "allBids",
          pipeline: [{ $match: softActive }, { $project: { _id: 1 } }]
        }
      },

      {
        $group: {
          _id: "$requesteeId",
          requestee: { $first: "$requestee" },
          requests: { $sum: 1 },
          requestsAwarded: { $sum: { $cond: [{ $ifNull: ["$acceptedBid", false] }, 1, 0] } },
          spendCents: { $sum: { $ifNull: ["$acceptedBid.amountCents", 0] } },
          bidsReceived: { $sum: { $size: "$allBids" } }
        }
      },

      ...(minAmount || maxAmount ? [{
        $match: {
          spendCents: {
            ...(minAmount ? { $gte: num(minAmount) } : {}),
            ...(maxAmount ? { $lte: num(maxAmount) } : {}),
          }
        }
      }] : []),

      {
        $project: {
          _id: 0,
          requesteeId: "$_id",
          requestee: 1,
          spendCents: 1,
          requests: 1,
          requestsAwarded: 1,
          bidsReceived: 1
        }
      },

      { $sort: { [sortField]: sortOrder, requesteeId: 1 } },

      {
        $facet: {
          rows: [
            { $skip: (num(page) - 1) * num(limit) },
            { $limit: num(limit) },
          ],
          meta: [{ $count: "total" }]
        }
      }
    ];

    const Request = (await import("../models/Request.js")).default;
    const [agg] = await Request.aggregate(pipeline);
    const rows = agg?.rows ?? [];
    const total = agg?.meta?.[0]?.total ?? 0;

    res.json({
      filters: { start, end, search, minAmount, maxAmount },
      sort: { sortBy, order },
      pagination: { total, page: num(page), pages: Math.ceil(total / num(limit)) },
      data: rows
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
// GET /api/admin/reports/requests
export const getRequestReport = async (req, res) => {
  try {
    const {
      start, end, search, status,
      sortBy = "createdAt", order = "desc",
      page = 1, limit = 20,
    } = req.query;

    const { gte, lte } = parseDateRange({ start, end });
    const rx = rxSafe(search);
    const sortField = ["bidsCount", "budgetCents", "date", "createdAt", "title"].includes(sortBy) ? sortBy : "createdAt";
    const sortOrder = order === "asc" ? 1 : -1;

    const matchReq = { ...softActive, ...(status ? { status } : {}) };
    if (gte || lte) matchReq.createdAt = { ...(gte ? { $gte: gte } : {}), ...(lte ? { $lte: lte } : {}) };

    const pipeline = [
      { $match: matchReq },

      {
        $lookup: {
          from: "requestees",
          localField: "requesteeId",
          foreignField: "_id",
          as: "requestee",
          pipeline: [{ $match: softActive }, { $project: { name: 1, email: 1, company: 1 } }]
        }
      },
      { $unwind: "$requestee" },

      ...(rx ? [{
        $match: {
          $or: [
            { title: rx }, { "requestee.name": rx }, { "requestee.email": rx }, { "requestee.company": rx }
          ]
        }
      }] : []),

      {
        $lookup: {
          from: "bids",
          localField: "_id",
          foreignField: "requestId",
          as: "bids",
          pipeline: [{ $match: softActive }, { $project: { _id: 1 } }]
        }
      },
      { $addFields: { bidsCount: { $size: "$bids" } } },

      { $sort: { [sortField]: sortOrder, _id: -1 } },

      {
        $facet: {
          rows: [
            { $skip: (num(page) - 1) * num(limit) },
            { $limit: num(limit) },
            {
              $project: {
                _id: 0,
                requestId: "$_id",
                req_id: 1,
                title: 1,
                status: 1,
                budgetCents: 1,
                date: 1,
                createdAt: 1,
                bidsCount: 1,
                requestee: 1
              }
            }
          ],
          meta: [{ $count: "total" }]
        }
      }
    ];

    const Request = (await import("../models/Request.js")).default;
    const [agg] = await Request.aggregate(pipeline);
    const rows = agg?.rows ?? [];
    const total = agg?.meta?.[0]?.total ?? 0;

    res.json({
      filters: { start, end, search, status },
      sort: { sortBy, order },
      pagination: { total, page: num(page), pages: Math.ceil(total / num(limit)) },
      data: rows
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
// List all webhook errors
export const listWebhookErrors = async (req, res) => {
  try {
    const errors = await WebhookError.find().sort({ createdAt: -1 }).limit(100);
    res.json(errors);
  } catch (err) {
    console.error("Failed to fetch webhook errors:", err);
    res.status(500).json({ message: "Failed to fetch webhook errors." });
  }
};

// Retry a failed webhook
export const retryWebhookError = async (req, res) => {
  const { errorId } = req.params;

  try {
    const webhookError = await WebhookError.findById(errorId);
    if (!webhookError) return res.status(404).json({ message: "Webhook error not found." });
    if (webhookError.resolved) return res.status(400).json({ message: "Webhook error already resolved." });

    // Retry by calling processing function directly
    await processCheckoutSessionCompleted(webhookError.rawEvent);

    // Mark as resolved
    webhookError.resolved = true;
    webhookError.resolvedAt = new Date();
    await webhookError.save();

    res.json({ message: "Webhook retried successfully and marked as resolved." });
  } catch (err) {
    console.error("Failed to retry webhook:", err);
    res.status(500).json({ message: "Failed to retry webhook.", error: err.message });
  }
};


export const getSupportStats = async (req, res) => {
  try {
    const [open, pending, closed] = await Promise.all([
      SupportTicket.countDocuments({ status: "open" }),
      SupportTicket.countDocuments({ status: "pending" }),
      SupportTicket.countDocuments({ status: "closed" }),
    ]);

    res.json({ open, pending, closed });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getAllSupportTickets = async (req, res) => {
  try {
    const { status } = req.query;

    const filter = {};
    if (status) filter.status = status;

    const tickets = await SupportTicket.find(filter)
      .sort({ lastMessageAt: -1 });

    // 🔥 Attach userName manually
    const formatted = await Promise.all(
      tickets.map(async (ticket) => {
        let userName = "Unknown";

        if (ticket.userRole === "requestee") {
          const user = await Requestee.findById(ticket.userId).select("name");
          if (user) userName = user.name;
        }

        if (ticket.userRole === "provider") {
          const user = await Provider.findById(ticket.userId).select("name");
          if (user) userName = user.name;
        }

        return {
          _id: ticket._id,
          ticketNumber: ticket.ticketNumber,
          subject: ticket.subject,
          issueType: ticket.issueType,
          status: ticket.status,
          userName,
          userType: ticket.userRole,
          updatedAt: ticket.updatedAt,
        };
      })
    );

    res.json({ tickets: formatted });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getSingleSupportTicket = async (req, res) => {
  try {
    const { ticketId } = req.params;

    const ticket = await SupportTicket.findById(ticketId);

    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    // 🔥 Get user name
    let userName = "Unknown";

    if (ticket.userRole === "requestee") {
      const user = await Requestee.findById(ticket.userId).select("name");
      if (user) userName = user.name;
    }

    if (ticket.userRole === "provider") {
      const user = await Provider.findById(ticket.userId).select("name");
      if (user) userName = user.name;
    }

    const messages = await SupportTicketMessage.find({
      ticketId: ticket._id,
    }).sort({ createdAt: 1 });

    res.json({
      ticket: {
        _id: ticket._id,
        ticketNumber: ticket.ticketNumber,
        subject: ticket.subject,
        issueType: ticket.issueType,
        status: ticket.status,
        userName,
        updatedAt: ticket.updatedAt,
        message: ticket.description,
      },
      messages: messages.map((msg) => ({
        _id: msg._id,
        sender: msg.senderRole === "admin" ? "admin" : "customer",
        text: msg.message,
        time: msg.createdAt,
      })),
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const replyToSupportTicket = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { message } = req.body;

    if (!message) {
      return res.status(400).json({ message: "Message is required" });
    }

    const ticket = await SupportTicket.findById(ticketId);

    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    // Create message
    const newMessage = await SupportTicketMessage.create({
      ticketId: ticket._id,
      senderId: req.user._id,
      senderRole: "admin",
      message,
    });

    // 🔥 Update ticket status → pending
    ticket.status = "pending";
    ticket.lastMessageAt = new Date();
    await ticket.save();

    await sendPushToAccount({
      role: ticket.userRole,
      accountId: ticket.userId,
      title: `New message from CaterBid`,
      messageBody: message.length > 50 ? message.substring(0, 47) + "..." : message,
      type: "support_ticket",
      extraData: {
        ticketId: ticket._id.toString(),
        messageId: newMessage._id.toString(),
      },
    });

    res.json({
      success: true,
      message: {
        _id: newMessage._id,
        sender: "admin",
        text: newMessage.message,
        time: newMessage.createdAt,
      },
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

export const updateSupportTicketStatus = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { status } = req.body;

    const allowedStatuses = ["open", "pending", "closed"];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    const ticket = await SupportTicket.findById(ticketId);

    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    // ✅ Prevent unnecessary update
    if (ticket.status === status) {
      return res.json({
        success: true,
        message: "Status already updated",
        ticket,
      });
    }

    const previousStatus = ticket.status;

    ticket.status = status;
    ticket.lastMessageAt = new Date();

    await ticket.save();

    // ✅ Better message for user
    let messageBody = "";

    if (previousStatus === "closed" && status === "open") {
      messageBody = "Your support ticket has been reopened.";
    } else if (status === "closed") {
      messageBody = "Your support ticket has been resolved.";
    } else if (status === "pending") {
      messageBody = "Support team has responded to your ticket.";
    } else {
      messageBody = `Ticket status updated to ${status}`;
    }

    // 🔔 Send notification
    await sendPushToAccount({
      role: ticket.userRole,
      accountId: ticket.userId,
      title: "Support Update",
      messageBody,
      type: "support_ticket",
      extraData: {
        ticketId: ticket._id.toString(),
      },
    });

    res.json({
      success: true,
      ticket,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};