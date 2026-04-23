import SupportTicket from "../models/SupportTicket.js";
import SupportTicketMessage from "../models/SupportTicketMessage.js";
import Notification from "../models/Notification.js";
import { generateTicketNumber } from "../utils/ticketNumber.js";
import Provider from "../models/Provider.js";
import Requestee from "../models/Requestee.js";
import { sendMail } from "../utils/mailer.js";

export const createTicket = async (req, res) => {
  try {
    const { subject, description, issueType } = req.body;

    const ticketNumber = generateTicketNumber();

    const role = req.role.toLowerCase();

    // ✅ Create Ticket
    const ticket = await SupportTicket.create({
      ticketNumber,
      userId: req.user._id,
      userRole: role,
      subject,
      description,
      issueType,
    });

    // ✅ Create First Message
    await SupportTicketMessage.create({
      ticketId: ticket._id,
      senderId: req.user._id,
      senderRole: role,
      message: description,
    });

    // ✅ Get user details
    let userEmail = "";
    let userName = "";

    if (role === "requestee") {
      const user = await Requestee.findById(req.user._id).select("email name");
      if (user) {
        userEmail = user.email;
        userName = user.name;
      }
    }

    if (role === "provider") {
      const user = await Provider.findById(req.user._id).select("email name");
      if (user) {
        userEmail = user.email;
        userName = user.name;
      }
    }

    // =========================
    // 📧 EMAIL TO ADMIN
    // =========================
    await sendMail({
      to: "support@caterbid.com", // 🔥 your admin email
      subject: `New Support Ticket - ${ticketNumber}`,
      html: `
        <div style="font-family:Arial,sans-serif">
          <h2>New Support Ticket Created</h2>
          <p><strong>Ticket:</strong> ${ticketNumber}</p>
          <p><strong>User:</strong> ${userName}</p>
          <p><strong>Issue:</strong> ${issueType}</p>
          <p><strong>Message:</strong></p>
          <p>${description}</p>
        </div>
      `,
    });

    // =========================
    // 📧 EMAIL TO USER
    // =========================
    if (userEmail) {
      await sendMail({
        to: userEmail,
        subject: `Your Support Ticket (${ticketNumber})`,
        html: `
          <div style="font-family:Arial,sans-serif">
            <p>Hi ${userName || "there"},</p>
            <p>Your support ticket has been created successfully.</p>

            <p><strong>Ticket Number:</strong> ${ticketNumber}</p>
            <p><strong>Issue:</strong> ${issueType}</p>

            <p>Our team will get back to you shortly.</p>

            <br/>
            <p>Thanks,<br/>CaterBid Support Team</p>
          </div>
        `,
      });
    }

    // =========================
    // 🔔 Notification (optional)
    // =========================
    await Notification.create({
      userId: req.user._id,
      role,
      title: "Support Ticket Created",
      body: `Your ticket ${ticketNumber} has been created`,
      type: "support_ticket",
      extraData: { ticketId: ticket._id },
    });

    res.status(201).json({
      success: true,
      ticket,
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

export const getTickets = async (req, res) => {
  try {

    const { status } = req.query;

    const filter = {
      userId: req.user._id
    };

    if (status) {
      filter.status = status;
    }

    const tickets = await SupportTicket.find(filter)
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      tickets
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getSingleTicket = async (req, res) => {
  try {

    const ticket = await SupportTicket.findById(req.params.ticketId);

    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    const messages = await SupportTicketMessage.find({
      ticketId: ticket._id
    }).sort({ createdAt: 1 });

    res.json({
      ticket,
      messages
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const sendTicketMessage = async (req, res) => {
  try {

    const { message } = req.body;

    const ticket = await SupportTicket.findById(req.params.ticketId);

    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    const newMessage = await SupportTicketMessage.create({
      ticketId: ticket._id,
      senderId: req.user._id,
      senderRole: req.role.toLowerCase(),
      message
    });

    ticket.lastMessageAt = new Date();

    await ticket.save();

    res.json({
      success: true,
      message: newMessage
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};