// src/controllers/authController.js
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import Requestee from "../models/Requestee.js";
import Provider from "../models/Provider.js";
import { sendMail } from "../utils/mailer.js";
import { generateNumericOTP, hashOTP } from "../utils/otp.js";
import { config } from "../config/env.js";
import Notification from "../models/Notification.js";
import Request from "../models/Request.js";
import Bid from "../models/Bid.js";

const signToken = (id, model, role) =>
  jwt.sign({ id, model, role }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });

export const signupUser = async (req, res) => {
  try {
    const { role, email, password, name, phoneNumber, companyName } = req.body;

    if (!["provider", "requestee"].includes(role)) {
      return res.status(400).json({ error: "Invalid role" });
    }

    // Check if email exists in either Provider or Requestee collection
    const existingProvider = await Provider.findOne({ email });
    const existingRequestee = await Requestee.findOne({ email });

    if (existingProvider || existingRequestee) {


      if(role === 'requestee' && existingRequestee && existingRequestee.isDeleted === true){
        // If the existing requestee is deleted, allow re-registration
        await Requestee.deleteOne({ email });
        await Request.deleteMany({ requesteeId: existingRequestee._id });
        await Notification.deleteMany({ userId: existingRequestee._id, role: 'requestee' });
        
        

      } else if(role === 'provider' && existingProvider && existingProvider.isDeleted === true){
        // If the existing provider is deleted, allow re-registration
        await Provider.deleteOne({ email });

         await Bid.deleteMany({ providerId: existingProvider._id });
         await Notification.deleteMany({ userId: existingProvider._id, role: 'provider' });
        
      }else if(role === 'requestee' && existingProvider && existingProvider.isDeleted === true){

         // If the existing provider is deleted, allow re-registration
        await Provider.deleteOne({ email });

         await Bid.deleteMany({ providerId: existingProvider._id });
         await Notification.deleteMany({ userId: existingProvider._id, role: 'provider' });
      }else if(role === 'provider' && existingRequestee && existingRequestee.isDeleted === true){
   // If the existing requestee is deleted, allow re-registration
        await Requestee.deleteOne({ email });
        await Request.deleteMany({ requesteeId: existingRequestee._id });
        await Notification.deleteMany({ userId: existingRequestee._id, role: 'requestee' });
        
      }
      
      else {
        return res.status(400).json({ error: "Email already exists" });
      }
    }

    const Model = role === "provider" ? Provider : Requestee;

    const hashedPassword = await bcrypt.hash(password, 10);
    const otp = generateNumericOTP(6);
    const otpHash = hashOTP(otp);

    const userData = {
      email,
      passwordHash: hashedPassword,
      name,
      phoneNumber,
      isverified: false,
      verification: { otpHash },
    };

    // Optional provider-specific data (uncomment if needed)
    // if (role === "provider") {
    //   userData.companyName = companyName;
    //   userData.location = {
    //     type: "Point",
    //     coordinates: [location?.lng ?? 0, location?.lat ?? 0]
    //   };
    // }

    const user = await Model.create(userData);

    await sendMail({
      to: email,
      subject: "Verify your email",
      text: `Your verification code is: ${otp}`,
      html: `
        <div style="font-family:Arial,sans-serif;line-height:1.6">
          <p>Hi ${name || "there"},</p>
          <p>Your verification code is:</p>
          <h2 style="letter-spacing:3px;margin:12px 0">${otp}</h2>
          <p>Enter this code in the app to verify your email.</p>
        </div>
      `,
    });

    return res.status(201).json({
      message: "Signup successful. Please verify your email with the OTP sent.",
      email: user.email,
      role,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

/**
 * Unified Email Verification (Provider / Requestee)
 */
export const verifyUserEmail = async (req, res) => {
  try {
    const { role, email, otp } = req.body;

    if (!["provider", "requestee"].includes(role)) {
      return res.status(400).json({ error: "Invalid role" });
    }

    const Model = role === "provider" ? Provider : Requestee;
    const user = await Model.findOne({ email });

    if (!user) return res.status(404).json({ error: "Account not found" });

    if (user.isverified) {
      // Already verified — just return token
      const token = signToken(
        user._id,
        role === "provider" ? "Provider" : "Requestee",
        role
      );

      const response = {
        _id: user._id,
        email: user.email,
        role,
        token,
      };

      if (role === "provider") {
        const locationMissing =
          !user.location ||
          !Array.isArray(user.location.coordinates) ||
          user.location.coordinates.length !== 2 ||
          (user.location.coordinates[0] === 0 &&
            user.location.coordinates[1] === 0);

        response.locationRequired = locationMissing;
      }

      return res.json(response);
    }

    const storedHash = user.verification?.otpHash;

    if (!storedHash) {
      return res.status(400).json({ error: "No OTP stored for this account" });
    }

    const incomingHash = hashOTP(otp);

    if (incomingHash !== storedHash) {
      return res.status(400).json({ error: "Invalid OTP" });
    }

    // Mark user as verified
    user.isverified = true;
    user.verification = {};
    await user.save();

    // Generate JWT
    const token = signToken(
      user._id,
      role === "provider" ? "Provider" : "Requestee",
      role
    );

    const response = {
      _id: user._id,
      email: user.email,
      role,
      token,
    };

    if (role === "provider") {
      const locationMissing =
        !user.location ||
        !Array.isArray(user.location.coordinates) ||
        user.location.coordinates.length !== 2 ||
        (user.location.coordinates[0] === 0 &&
          user.location.coordinates[1] === 0);

      response.locationRequired = locationMissing;
    }

    return res.json(response);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

/**
 * Unified Login (Requestee, Provider).
 */
export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    let user;

    // --- Requestee ---
    user = await Requestee.findOne({ email });
    if (user) {
      if (user.isDeleted) {
        return res.status(403).json({
          error: "This account has been deactivated. Please contact support.",
        });
      }

      const ok = await bcrypt.compare(password, user.passwordHash);
      if (!ok) {
        return res.status(401).json({ error: "Invalid credentials" });
      }

      if (!user.isverified) {
        // ⏳ Resend OTP
        const otp = generateNumericOTP(6);
        const otpHash = hashOTP(otp);
        user.verification.otpHash = otpHash;
        await user.save();

        await sendMail({
          to: user.email,
          subject: "Resent Verification Code",
          text: `Your new verification code is: ${otp}`,
          html: `
            <div style="font-family:Arial,sans-serif;line-height:1.6">
              <p>Hi ${user.name || "there"},</p>
              <p>Your new verification code is:</p>
              <h2 style="letter-spacing:3px;margin:12px 0">${otp}</h2>
              <p>Please use this code to verify your email address.</p>
            </div>
          `,
        });

        return res.status(403).json({
          error: "Email not verified. OTP has been resent.",
          isverified: false,
          role: "requestee",
        });
      }

      const token = signToken(user._id, "Requestee", "requestee");
      return res.json({ _id: user._id, role: "requestee", email, token });
    }

    // --- Provider ---
    user = await Provider.findOne({ email });
    if (user) {
      if (user.isDeleted) {
        return res.status(403).json({
          error: "This account has been deactivated. Please contact support.",
        });
      }

      const ok = await bcrypt.compare(password, user.passwordHash);
      if (!ok) {
        return res.status(401).json({ error: "Invalid credentials" });
      }

      if (!user.isverified) {
        // ⏳ Resend OTP
        const otp = generateNumericOTP(6);
        const otpHash = hashOTP(otp);
        user.verification.otpHash = otpHash;
        await user.save();

        await sendMail({
          to: user.email,
          subject: "Resent Verification Code",
          text: `Your new verification code is: ${otp}`,
          html: `
            <div style="font-family:Arial,sans-serif;line-height:1.6">
              <p>Hi ${user.name || "there"},</p>
              <p>Your new verification code is:</p>
              <h2 style="letter-spacing:3px;margin:12px 0">${otp}</h2>
              <p>Please use this code to verify your email address.</p>
            </div>
          `,
        });

        return res.status(403).json({
          error: "Email not verified. OTP has been resent.",
          isverified: false,
          role: "provider",
        });
      }
      //old code with provider giving his location at sign up
      //   const token = signToken(user._id, "Provider", "provider");
      //   return res.json({ _id: user._id, role: "provider", email, token });

      //this code is the updated version to not take location at sign up and instead give a flag so the user can update his location
      const token = signToken(user._id, "Provider", "provider");

      const locationMissing =
        !user.location ||
        !Array.isArray(user.location.coordinates) ||
        user.location.coordinates.length !== 2 ||
        (user.location.coordinates[0] === 0 &&
          user.location.coordinates[1] === 0);

      return res.json({
        _id: user._id,
        role: "provider",
        email,
        token,
        locationRequired: locationMissing, // this flag is to send the location as missing if the user doesnt have one
      });
    }

    return res.status(404).json({ error: "User not found" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message });
  }
};
// RESEND OTP FOR BOTH
export const resendOtp = async (req, res) => {
  try {
    const { email, role } = req.body;

    // Validate role
    if (!["provider", "requestee"].includes(role)) {
      return res.status(400).json({ error: "Invalid role" });
    }

    const Model = role === "provider" ? Provider : Requestee;
    const user = await Model.findOne({ email });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    if (user.isverified) {
      return res
        .status(400)
        .json({ error: "Email is already verified. No need to resend OTP." });
    }

    // Generate new OTP and hash it
    const otp = generateNumericOTP(6);
    const otpHash = hashOTP(otp);

    // Update verification info
    user.verification = { otpHash };
    await user.save();

    // Send new OTP via email
    await sendMail({
      to: user.email,
      subject: "Resent Verification Code",
      text: `Your new verification code is: ${otp}`,
      html: `
        <div style="font-family:Arial,sans-serif;line-height:1.6">
          <p>Hi ${user.name || "there"},</p>
          <p>Your new verification code is:</p>
          <h2 style="letter-spacing:3px;margin:12px 0">${otp}</h2>
          <p>Please use this code to verify your email address.</p>
        </div>
      `,
    });

    return res.json({
      message: "A new OTP has been sent to your email.",
      email: user.email,
      role,
    });
  } catch (err) {
    console.error("Resend OTP error:", err);
    return res.status(500).json({ error: err.message });
  }
};

/**
 * Unified Forgot Password (Provider / Requestee)
 */
export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    // Try to find user in both collections
    const userInProvider = await Provider.findOne({ email });
    const userInRequestee = await Requestee.findOne({ email });

    const user = userInProvider || userInRequestee;
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Generate and hash OTP
    const otp = generateNumericOTP(6);
    const otpHash = hashOTP(otp);
    user.verification.otpHash = otpHash;
    await user.save();

    // Send reset OTP via email
    await sendMail({
      to: email,
      subject: "Password Reset OTP",
      text: `Your password reset code is: ${otp}`,
      html: `
        <div style="font-family:Arial,sans-serif;line-height:1.6">
          <p>Hi ${user.name || "there"},</p>
          <p>Your password reset code is:</p>
          <h2 style="letter-spacing:3px;margin:12px 0">${otp}</h2>
          <p>Enter this code in the app to reset your password.</p>
        </div>
      `,
    });

    return res.json({ message: "Password reset OTP sent to your email." });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

/**
 * Step 1: Verify Reset OTP (Provider / Requestee)
 * POST /auth/verify-reset-otp
 * body: { email, otp }
 */
export const verifyResetOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    // Look up in both collections
    const userInProvider = await Provider.findOne({ email });
    const userInRequestee = await Requestee.findOne({ email });
    const user = userInProvider || userInRequestee;

    if (!user) return res.status(404).json({ error: "User not found" });

    const storedHash = user.verification?.otpHash;
    if (!storedHash) {
      return res.status(400).json({ error: "No OTP stored for this account" });
    }

    const incomingHash = hashOTP(otp);
    if (incomingHash !== storedHash) {
      return res.status(400).json({ error: "Invalid OTP" });
    }

    // Ensure object exists, then mark reset ready and clear OTP
    user.verification = user.verification || {};
    user.verification.otpHash = undefined;

    await user.save();

    return res.json({
      message: "OTP verified. You may now set a new password.",
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
/**
 * Step 2: Set New Password (Provider / Requestee)
 * POST /auth/set-new-password
 * body: { email, newPassword }
 */
export const setNewPassword = async (req, res) => {
  try {
    const { email, newPassword } = req.body;

    // Look up in both collections
    const userInProvider = await Provider.findOne({ email });
    const userInRequestee = await Requestee.findOne({ email });
    const user = userInProvider || userInRequestee;

    if (!user) return res.status(404).json({ error: "User not found" });

    // (Optional) enforce password policy here
    // if (newPassword.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters long" });

    user.passwordHash = await bcrypt.hash(newPassword, 10);

    // Clear reset flag and any leftover verification fields
    user.verification.resetReady = undefined;
    user.verification.otpHash = undefined;

    await user.save();

    return res.json({
      message: "Password reset successful. You can now log in.",
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    // Validate inputs
    if (!currentPassword || !newPassword) {
      return res
        .status(400)
        .json({ error: "Both current and new passwords are required" });
    }

    // Extract user info from middleware
    const id = req.user._id;              // comes from Mongoose document
    const role = req.role.toLowerCase();  // comes from authMiddleware

    // Determine which model to use
    const Model = role === "provider" ? Provider : Requestee;

    // Find user by ID
    const user = await Model.findById(id);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Compare current password
    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: "Current password is incorrect" });
    }

    // Validate new password
    if (newPassword.length < 8) {
      return res
        .status(400)
        .json({ error: "Password must be at least 8 characters long" });
    }

    // Hash and save new password
    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await user.save();

    return res.json({ message: "Password changed successfully" });
  } catch (err) {
    console.error("Change password error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
};