// src/middleware/adminAuth.js
import jwt from "jsonwebtoken";
import SuperAdmin from "../models/SuperAdmin.js";

export default async function protectAdmin(req, res, next) {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith("Bearer")) {
    try {
      token = req.headers.authorization.split(" ")[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.admin = await SuperAdmin.findById(decoded.id).select("-passwordHash");
      if (!req.admin) return res.status(401).json({ error: "Not authorized as admin" });
      next();
    } catch (error) {
      res.status(401).json({ error: "Not authorized, token failed" });
    }
  } else {
    res.status(401).json({ error: "No token provided" });
  }
}
