import jwt from "jsonwebtoken";
import SuperAdmin from "../models/SuperAdmin.js";
import Provider from "../models/Provider.js";
import Requestee from "../models/Requestee.js";

export const socketAuthMiddleware = async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(" ")[1];

    if (!token) {
      return next(new Error("Authentication error: No token provided"));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const { id, model } = decoded;

    const Model =
      model === "Provider"
        ? Provider
        : model === "Requestee"
          ? Requestee
          : SuperAdmin;

    const user = await Model.findById(id).select("-passwordHash");
    if (!user || user.isDeleted) {
      return next(new Error("Authentication error: User not found or deactivated"));
    }

    // Attach user info to socket
    socket.user = user;
    socket.role = model;
    next();
  } catch (err) {
    console.error("Socket Auth Error:", err.message);
    next(new Error("Authentication error: Invalid or expired token"));
  }
};
