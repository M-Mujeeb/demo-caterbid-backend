// src/middleware/authMiddleware.js
import jwt from "jsonwebtoken";
import SuperAdmin from "../models/SuperAdmin.js";
import Provider from "../models/Provider.js";
import Requestee from "../models/Requestee.js";

export const authMiddleware = (requiredRole = null) => async (req, res, next) => {
  debugger
  try {
    // --- Validate Authorization Header ---
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Not authorized, no token provided" });
    }

    // --- Extract and Verify Token ---
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const { id, model } = decoded;

    // --- Determine Which Model to Use ---
    const Model =
      model === "Provider"
        ? Provider
        : model === "Requestee"
        ? Requestee
        : SuperAdmin;

    // --- Find User and Exclude Sensitive Fields ---
    const user = await Model.findById(id).select("-passwordHash");
    if (!user || user.isDeleted) {
      return res
        .status(403)
        .json({ error: "Account not found or has been deactivated" });
    }


    const currentRole = model.toLowerCase();
if (requiredRole) {
  // Case 1: requiredRole is a string
  if (typeof requiredRole === "string") {
    if (currentRole !== requiredRole.toLowerCase()) {
      return res.status(403).json({ error: "Forbidden: insufficient role" });
    }
  }

  // Case 2: requiredRole is an array
  else if (Array.isArray(requiredRole)) {
    const allowedRoles = requiredRole.map(r => r.toLowerCase());
    if (!allowedRoles.includes(currentRole)) {
      return res.status(403).json({ error: "Forbidden: insufficient role" });
    }
  }
}






    // --- Attach to Request for Controllers ---
    req.user = user;
    req.role = model;
    req.model = model;

    next();
  } catch (err) {
    console.error("Auth Middleware Error:", err.message);
    return res.status(401).json({ error: "Invalid or expired token" });
  }
};
