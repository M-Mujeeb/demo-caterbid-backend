// src/routes/adminRoutes.js
import express from "express";
import upload from "../config/multer.js";
import {
  loginAdmin,
  // createRequestee,
  getBidsForRequest,
  listRequestees,
  listProviders,
  updateRequestee,
  deleteRequestee,
  updateProvider,
  deleteProvider,
  listRequests,
  listBids,
  updateRequest,
  deleteRequest,
  updateBid,
  deleteBid,
  getCounts,
  forgotPassword,
  verifyOtp,
  resetPassword,
  changePassword,
  updateSuperAdminProfile,
  getmyprofile,
  getRevenueMetrics,
  getSignupMetrics,
  getProviderReport,
  getRequesteeReport,
  getRequestReport,
  listWebhookErrors,
  retryWebhookError,
  getSupportStats,
  getAllSupportTickets,
  getSingleSupportTicket,
  replyToSupportTicket,
  updateSupportTicketStatus

} from "../controllers/adminController.js";

import { authMiddleware } from "../middleware/authMiddleware.js";
import { validate } from "../middleware/validate.js";
import { updateRequesteeSchema, updateProviderSchema } from "../validation/adminValidation.js";

const router = express.Router();

// ---- AUTH ----
router.post("/login", loginAdmin);
router.post("/change-password", authMiddleware("superadmin"), changePassword);


// ---- PROFILE ----
router.put(
  "/profile",
  authMiddleware("superadmin"),
  upload.single("picture"), // handles optional profile picture upload
  updateSuperAdminProfile
);
router.get('/profile-details', authMiddleware('superadmin'), getmyprofile);



// ---- PASSWORD RECOVERY ----
router.post("/forgot-password", forgotPassword);
router.post("/verify-otp", verifyOtp);
router.post("/reset-password", resetPassword);

// ---- REQUESTEES ----
router.get("/requestees", authMiddleware("superadmin"), listRequestees);
router.put("/requestees/:id", authMiddleware("superadmin"), validate(updateRequesteeSchema), updateRequestee);
router.delete("/requestees/:id", authMiddleware("superadmin"), deleteRequestee);

// ---- PROVIDERS ----
router.get("/providers", authMiddleware("superadmin"), listProviders);
router.put("/providers/:id", authMiddleware("superadmin"), validate(updateProviderSchema), updateProvider);
router.delete("/providers/:id", authMiddleware("superadmin"), deleteProvider);

// ---- REQUESTS ----
router.get("/requests", authMiddleware("superadmin"), listRequests);
router.put("/requests/:id", authMiddleware("superadmin"), updateRequest);
router.delete("/requests/:id", authMiddleware("superadmin"), deleteRequest);

// Get all bids for a specific request
router.get("/requests/:requestId/bids", authMiddleware("superadmin"), getBidsForRequest);

// ---- BIDS ----
router.get("/bids", authMiddleware("superadmin"), listBids);
router.put("/bids/:id", authMiddleware("superadmin"), updateBid);
router.delete("/bids/:id", authMiddleware("superadmin"), deleteBid);

// ---- DASHBOARD COUNTS ----
router.get("/counts", authMiddleware("superadmin"), getCounts);

// ---- REVENUE METRICS ----
router.get("/metrics/revenue", authMiddleware("superadmin"), getRevenueMetrics);

// ---- SIGN-UP METRICS ----
router.get("/metrics/signups", authMiddleware("superadmin"), getSignupMetrics);

// ---- REPORT PROVIDER ----
router.get("/reports/providers", authMiddleware("superadmin"), getProviderReport);

// ---- REPORT REQUESTEE ----
router.get("/reports/requestees", authMiddleware("superadmin"), getRequesteeReport);

// ---- REPORT REQUESTS ----
router.get("/reports/requests", authMiddleware("superadmin"), getRequestReport);

// ---- WEBHOOK ERROR ----
router.get("/webhook-errors", authMiddleware("superadmin"), listWebhookErrors);
router.post("/webhook-errors/:errorId/retry", authMiddleware("superadmin"), retryWebhookError);


// ---- SUPPORT TICKETS ----
router.get("/support/stats", authMiddleware("superadmin"), getSupportStats);
router.get("/support/tickets", authMiddleware("superadmin"), getAllSupportTickets);
router.get("/support/tickets/:ticketId", authMiddleware("superadmin"), getSingleSupportTicket);
router.post("/support/tickets/:ticketId/reply", authMiddleware("superadmin"), replyToSupportTicket);
router.patch("/support/tickets/:ticketId/status", authMiddleware("superadmin"), updateSupportTicketStatus);




export default router;
