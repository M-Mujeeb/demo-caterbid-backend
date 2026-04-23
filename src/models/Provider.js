import  required  from "joi";
import mongoose from "mongoose";

// Minimal verification subdoc: only stores the hashed OTP (no expiry/resend)
const verificationSchema = new mongoose.Schema(
  {
    otpHash: { type: String }, 
  },
  { _id: false }
);

const providerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    companyName: { type: String },
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true },
    phoneNumber: { type: String, default: null},
    profilePicture: { type: String },
    isverified: { type: Boolean, default: false },
    businessType: {type: String, required: false },
    description: {type: String, required: false},

    // Email verification (OTP)
    verification: { type: verificationSchema, default: {} },
    //address
    address: { type: String },
    device_tokens: [{ type: String }],

    // GeoJSON point for location
    location: {
      type: { type: String, enum: ["Point"], default: "Point" },
      coordinates: { type: [Number], default: [0, 0] } // [lng, lat]
    },
    //stripeaccount added //after onboarding
    stripeAccountId: {type: String},
    isDeleted: { type: Boolean, default: false },
    deletedAt: Date,

  },
  
  { timestamps: true }
);

providerSchema.index({ location: "2dsphere" });

export default mongoose.model("Provider", providerSchema);
