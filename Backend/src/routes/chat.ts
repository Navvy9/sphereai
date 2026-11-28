import { Router } from "express";
import authMiddleware from "../middleware/auth.middleware";
import { chat } from "../controllers/chat.controller";

const router = Router();
router.post("/", authMiddleware, chat);

export default router;
