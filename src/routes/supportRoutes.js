import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import * as SupportController from "../controllers/SupportController.js";

const router = express.Router();


// Create a ticket
router.post("/tickets", authMiddleware(), SupportController.createTicket);

// Get all tickets
router.get("/tickets", authMiddleware(), SupportController.getTickets);

// Get a single ticket
router.get("/tickets/:ticketId", authMiddleware(), SupportController.getSingleTicket);

// Send Message in ticket
router.post("/tickets/:ticketId/message", authMiddleware(), SupportController.sendTicketMessage);


export default router;
