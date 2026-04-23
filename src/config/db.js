import mongoose from "mongoose";
import { config } from "../config/env.js";
import { mongooseTimezonePlugin } from "../utils/mongooseTimezonePlugin.js";

mongoose.plugin(mongooseTimezonePlugin);

const connectDB = async () => {
  try {
     const options = {
     
    
      dbName: config.dbName,
    };
    const conn = await mongoose.connect(config.mongoUri,options);
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error("❌ MongoDB connection error:", error);
    process.exit(1);
  }
};

export default connectDB;
