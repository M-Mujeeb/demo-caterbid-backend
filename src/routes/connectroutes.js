// /routes/connectRoutes.js
import express from "express";
import { handleRefresh, handleReturn } from "../controllers/onboardconnectController.js";

const router = express.Router();

router.get("/connect/refresh", handleRefresh);
router.get("/connect/return", handleReturn);

export default router;
