import mongoose from "mongoose";

const requestSchema = new mongoose.Schema(
  {
    // Changed from createdBy to requesteeId
    requesteeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Requestee",
      required: true,
    },
    REQ_ID:{ type: String, required: true, unique: true},
    title: { type: String, required: true },
    
    // Added both budgetCents and budgetDollars
    budgetCents: { type: Number, default: 0 }, // Budget in cents
    budgetDollars: { type: Number, default: 0 }, // Budget in dollars
    
    currency: { type: String, default: "usd" }, // Currency (defaults to USD)
    //address added
    address: { type: String },

    numPeople: { type: Number, required: true },
    date: { type: Date, required: true },
    description: {type: String},
    location: {
      type: { type: String, enum: ["Point"], default: "Point" },
      coordinates: { type: [Number], required: true }, // [lng, lat]
    },

    status: {
      type: String,
      enum: ["open", "awarded", "delivered", "cancelled"],
      default: "open",
    },
    
    acceptedBidId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Bid",
    },
    isDeleted: { type: Boolean, default: false },
    deletedAt: Date,

  },
  
  { timestamps: true }
);

// Adding geospatial index for location to allow efficient querying
requestSchema.index({ location: "2dsphere" });

export default mongoose.model("Request", requestSchema);
