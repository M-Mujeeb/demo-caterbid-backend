import mongoose from "mongoose";
import dotenv from "dotenv";
import Bid from "../models/Bid.js";
import { generateBidId } from "../utils/idgenerator.js"; 
// adjust path if needed

dotenv.config();

async function populateMissingBIDIDs() {
  try {
    console.log("Connecting to DB...");
    await mongoose.connect(process.env.MONGO_URI);

    console.log("Finding bids with missing BID_ID...");

    const missingBids = await Bid.find({
      $or: [
        { BID_ID: { $exists: false } },
        { BID_ID: null },
        { BID_ID: "" }
      ]
    });

    console.log(`Found ${missingBids.length} bids without BID_ID.`);

    for (const bid of missingBids) {
      let newID;
      let isUnique = false;

      // Ensure BID_ID is unique
      while (!isUnique) {
        newID = generateBidId(); // your helper function
        const exists = await Bid.findOne({ BID_ID: newID });
        if (!exists) isUnique = true;
      }

      bid.BID_ID = newID;
      await bid.save();

      console.log(`→ Updated bid ${bid._id} with BID_ID: ${bid.BID_ID}`);
    }

    console.log("Completed successfully.");
    process.exit(0);

  } catch (err) {
    console.error("Error:", err);
    process.exit(1);
  }
}

populateMissingBIDIDs();
