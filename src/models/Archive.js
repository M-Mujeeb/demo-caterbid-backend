import mongoose from "mongoose";

const archiveSchema = new mongoose.Schema({
  modelType: { type: String, required: true }, // "Provider", "Requestee", etc.
  originalId: { type: mongoose.Schema.Types.ObjectId, required: true },
  data: { type: Object, required: true },
  deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: "SuperAdmin" },
  deletedAt: { type: Date, default: Date.now }
});

export default mongoose.model("Archive", archiveSchema);
