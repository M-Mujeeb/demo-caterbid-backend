import mongoose from "mongoose";
import bcrypt from "bcryptjs";
const verificationSchema= new mongoose.Schema(
  {
    otpHash: {type: String},
  },
  {_id: false}
);

const requesteeSchema = new mongoose.Schema({
  name: { type: String, required: true },
  company: { type: String },
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  phoneNumber: { type: String, default: null},
  profilePicture: { type: String },
  isverified: { type: Boolean, default: false },

  verification:{ type: verificationSchema, default: {}},
  device_tokens: [{ type: String }],
  isDeleted: { type: Boolean, default: false },
  deletedAt: Date,
}, { timestamps: true });


export default mongoose.model("Requestee", requesteeSchema);
