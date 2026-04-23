import { Router } from "express";
import { registerToken, removeToken } from "../controllers/pushController.js";

const router = Router();

router.post("/register", registerToken);
router.post("/remove", removeToken);

export default router;
