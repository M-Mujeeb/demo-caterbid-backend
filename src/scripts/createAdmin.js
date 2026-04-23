
import connectDB from "../config/db.js";
import SuperAdmin from "../models/SuperAdmin.js";
import bcrypt from "bcryptjs";

// dotenv.config();

import { config } from "../config/env.js";

const run = async () => {
  try {
    await connectDB();

    const email = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;
    const name = process.env.ADMIN_NAME || "Super Admin";

    if (!email || !password) {
      console.error("Please set ADMIN_EMAIL and ADMIN_PASSWORD in .env");
      process.exit(1);
    }

    const existing = await SuperAdmin.findOne({ email });
    if (existing) {
      console.log("⚠️ SuperAdmin already exists:", email);
      process.exit(0);
    }

    console.log("Creating SuperAdmin with email:", email);
    console.log("Creating SuperAdmin with password:", password);
    // Hash the password BEFORE saving
    const passwordHash = await bcrypt.hash(password, 10);

    const admin = await SuperAdmin.create({
      name,
      email,
      passwordHash,
    });

    console.log("✅ SuperAdmin created:", admin.email);
    process.exit(0);
  } catch (err) {
    console.error("❌ createAdmin error:", err);
    process.exit(1);
  }
};

run();
