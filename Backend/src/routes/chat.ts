import { Router } from "express";
import authMiddleware from "../middleware/auth.middleware";
import {
  chat,
  deleteConversation,
  getConversation,
  listConversations,
} from "../controllers/chat.controller";

const router = Router();
router.post("/", authMiddleware, chat);
router.get("/conversations", authMiddleware, listConversations);
router.get("/conversations/:id", authMiddleware, getConversation);
router.delete("/conversations/:id", authMiddleware, deleteConversation);

export default router;
