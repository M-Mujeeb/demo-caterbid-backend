import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import upload from "../config/multer.js";

// Import controller functions
import {
  getAllRequests,
  placeBid,
  getMyBids,
  updateProviderLocation,
  uploadProfilePicture,
  updateProviderProfile,
  getProviderProfile,
  deleteMyAccount
} from "../controllers/providerController.js";
import {
  createOnboardingLink,
  getStripeAccountStatus,
  createLoginLink,
  test, // optional
} from "../controllers/onboardconnectController.js"; // <-- use your actual file name
import {
  changePassword
} from "../controllers/authController.js"
const router = express.Router();

/**
 * Provider: Get active requests near provider (within 30 miles)
 */
router.get("/requests", authMiddleware("provider"), getAllRequests);

/**
 * Provider: Place a bid with optional attachment
 */
router.post(
  "/bids",
  authMiddleware("provider"),
  upload.single("attachment"),
  placeBid
);

/**
 * Provider: Get all my bids
 */
router.get("/bids", authMiddleware("provider"), getMyBids);

/**
 * Provider ↔ Stripe Connect
 */
router.post(
  "/connect/onboarding-link",
  authMiddleware("provider"),
  createOnboardingLink
);

router.get(
  "/connect/status",
  authMiddleware("provider"),
  getStripeAccountStatus
);

router.get("/connect/login-link", authMiddleware("provider"), createLoginLink);

// Optional diagnostic
router.get("/connect/test", authMiddleware("provider"), test);

/**
 * Provider: Upload profile picture
 */
router.put(
  "/profile-picture",
  authMiddleware("provider"),
  upload.single("profilePicture"),
  uploadProfilePicture
);

//updating the location of the provider
router.put("/location", authMiddleware("provider"), updateProviderLocation);


router.put(
  "/profile",
  authMiddleware("provider"),
  upload.single("profilePicture"),
  updateProviderProfile
);


// changing password api

router.put(
  "/change-password",
  authMiddleware("provider"),
  changePassword
);

// get profile details api 

router.get('/profile-details', authMiddleware("provider"), getProviderProfile);

// delete provider account (soft delete)
router.delete("/me", authMiddleware("provider"), deleteMyAccount);


export default router;
