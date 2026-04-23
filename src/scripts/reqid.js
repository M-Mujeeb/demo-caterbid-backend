import mongoose from "mongoose";
import dotenv from "dotenv";
import Request from "../models/Request.js";

import { generateReqId } from "../utils/idgenerator.js";
// adjust path if needed

dotenv.config();

async function populateMissingREQIDs() {
  try {
    console.log("Connecting to DB...");
    await mongoose.connect(process.env.MONGO_URI);

    console.log("Finding requests with missing REQ_ID...");


    const missing = await Request.find({
      $or: [
        { REQ_ID: { $exists: false } },
        { REQ_ID: null },
        { REQ_ID: "" }
      ]
    });

    console.log(`Found ${missing.length} requests without REQ_ID.`);

    for (const req of missing) {
      req.REQ_ID = generateReqId(); // your helper
      await req.save();

      console.log(`→ Updated request ${req._id} with REQ_ID: ${req.REQ_ID}`);
    }

    console.log("Completed successfully.");
    process.exit(0);

  } catch (err) {
    console.error("Error:", err);
    process.exit(1);
  }
}

populateMissingREQIDs();
