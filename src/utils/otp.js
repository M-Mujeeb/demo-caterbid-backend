// src/utils/otp.js
import crypto from "crypto";

export function generateNumericOTP(length = 6) {
  // 6-digit numeric, zero-padded
  const n = Math.floor(Math.random() * Math.pow(10, length));
  return String(n).padStart(length, "0");
}

export function hashOTP(otp) {
  return crypto.createHash("sha256").update(String(otp)).digest("hex");
}
