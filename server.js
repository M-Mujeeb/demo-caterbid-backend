// app.js
import express from "express";
import { config } from "./src/config/env.js"
import cors from "cors"; // Import CORS
import connectDB from "./src/config/db.js";
import adminRoutes from "./src/routes/adminRoutes.js";
import authRoutes from "./src/routes/authRoutes.js";
import providerRoutes from "./src/routes/providerRoutes.js";
import requesteeRoutes from "./src/routes/requesteeRoutes.js";
import stripeWebhookRoutes from "./src/routes/stripewebhookRoutes.js";
import pushRoutes from "./src/routes/pushtokenRoutes.js"
import supportRoutes from "./src/routes/supportRoutes.js";
import morgan from "morgan";
import getDirname from "./src/utils/getDirname.js";
import connectroutes from "./src/routes/connectroutes.js"
import notificationRoutes from "./src/routes/notificationRoutes.js";
import chatRoutes from "./src/routes/chatRoutes.js";
import './src/cron/SendMoneyJob.js'
import { createServer } from "http";
import { Server } from "socket.io";
import { socketAuthMiddleware } from "./src/middleware/socketAuth.js";
import { initSocketHandlers } from "./src/services/socketService.js";

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*", // Adjust in production
    methods: ["GET", "POST"]
  }
});

// Attach Socket.io to request object for use in controllers
app.use((req, res, next) => {
  req.io = io;
  next();
});

const PORT = config.port;



app.use(morgan("tiny"));
app.disable("x-powered-by");
// Connect to DB
connectDB();


// 1) Mount Stripe webhooks FIRST (they need raw body)
app.use(stripeWebhookRoutes);

// Enable CORS
app.use(cors()); // This will enable CORS for all routes

// Middleware
// JSON parsers with limits
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Use the function with import.meta.url to get the current directory
const __dirname = getDirname(import.meta.url);







app.use("/.well-known", (req, res, next) => {
  // Set Content-Type for apple-app-site-association
  if (req.path === '/apple-app-site-association') {
    res.setHeader('Content-Type', 'application/json');
  }
  next();
}, express.static("src/.well-known"));

// Serve uploads
app.use("/uploads", express.static("uploads"));


// Base
app.get("/", (req, res) => res.send("API is running..."));

// Mount routes
app.use("/api/admin", adminRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/provider", providerRoutes);
app.use("/api/requestee", requesteeRoutes);
app.use("/push", pushRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/support", supportRoutes);
app.use(connectroutes);

// 404 fallback 
app.use((req, res) => res.status(404).json({ error: "Not found" }));

// Initialize Socket.io authentication and handlers
io.use(socketAuthMiddleware);
initSocketHandlers(io);

// Start
httpServer.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
