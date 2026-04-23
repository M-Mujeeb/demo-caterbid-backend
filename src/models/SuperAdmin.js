import mongoose from "mongoose";

// Reuse verification schema from Provider
const verificationSchema = new mongoose.Schema(
  {
    otpHash: { type: String },
  },
  { _id: false }
);

const superAdminSchema = new mongoose.Schema({
  name: { type: String, default: "Super Admin" },
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  picture: { type: String },
  
  verification: { type: verificationSchema, default: {} },
}, { timestamps: true });

export default mongoose.model("SuperAdmin", superAdminSchema);
