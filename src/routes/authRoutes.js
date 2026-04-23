import express from "express";
import {
  signupUser,
  verifyUserEmail,
  loginUser,
  forgotPassword,
  verifyResetOtp,     
  setNewPassword,
  resendOtp
} from "../controllers/authController.js";

import {
  signupSchema,
  verifySchema,
  loginSchema,
  forgotPasswordSchema,
  verifyResetOtpSchema,
  setNewPasswordSchema
} from "../validation/authValidation.js";

import { validate } from "../middleware/validate.js";

const router = express.Router();

// Unified Signup
router.post("/signup", validate(signupSchema), signupUser);

// Unified Email Verification
router.post("/verify", validate(verifySchema), verifyUserEmail);

// Unified Login
router.post("/login", validate(loginSchema), loginUser);

// Forgot Password
router.post("/forgot-password", validate(forgotPasswordSchema), forgotPassword);

// resend the otp
router.post("/resend-otp", resendOtp);

// verify reset otp
router.post("/verify-reset-otp", validate(verifyResetOtpSchema), verifyResetOtp);

// set new password
router.post("/set-new-password", validate(setNewPasswordSchema), setNewPassword);
export default router;
