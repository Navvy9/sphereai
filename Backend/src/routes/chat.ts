import { Router } from "express";
import authMiddleware from "../middleware/auth.middleware";
import {
  chat,
  getConversation,
  listConversations,
} from "../controllers/chat.controller";

const router = Router();
router.post("/", authMiddleware, chat);
router.get("/conversations", authMiddleware, listConversations);
router.get("/conversations/:id", authMiddleware, getConversation);

export default router;
