// src/routes/producerRoutes.js
import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import upload from "../config/multer.js";
import  { markRequestDelivered} from "../controllers/transferController.js"
import {
  createRequest,
  getMyRequests,
  getBidsForRequest,
  acceptBid,
  uploadProfilePicture,
  updateProfile,
  getRequesteeProfile,
  deleteMyAccountRequestee,
  deleteMyRequest,
  editRequest
} from "../controllers/requesteeController.js";
import {
  changePassword
} from "../controllers/authController.js"
const router = express.Router();


// Create a new service request
router.post("/requests", authMiddleware("requestee"), createRequest);

// Get all my requests
router.get("/my-requests", authMiddleware("requestee"), getMyRequests);

// Get bids for a specific request
router.get(
  "/my-requests/:requestId/bids",
  authMiddleware("requestee"),
  getBidsForRequest
);

// Accept a bid for a specific request
router.put(
  "/my-requests/:requestId/bids/:bidId/accept",
  authMiddleware("requestee"),
  acceptBid
);

// Upload profile picture
router.put(
  "/profile-picture",
  authMiddleware("requestee"),
  upload.single("profilePicture"),
  uploadProfilePicture
);

/**
 * Requestee: Mark a request as delivered
 */
router.put(
  "/requests/:id/delivered",
  authMiddleware("requestee"),
  markRequestDelivered
);


//updating the profile route
router.put(
  "/profile",
  authMiddleware("requestee"),
  upload.single("profilePicture"),
  updateProfile
);

//changing password api

router.put(
  "/change-password",
  authMiddleware("requestee"),
  changePassword
);

// get profile details api 

router.get("/profile-details", authMiddleware("requestee"), getRequesteeProfile);

//deleteRequest
router.delete("/deleteMyRequest/:requestId", authMiddleware("requestee"), deleteMyRequest);

// Edit request (only if no bids)
router.put(
  "/editrequest/:requestId",
  authMiddleware("requestee"),
  editRequest
);


// delete requestee
router.delete("/me", authMiddleware("requestee"),deleteMyAccountRequestee)

export default router;

