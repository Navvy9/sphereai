import { Request, Response } from "express";
import {
  chatWithDocuments,
  deleteChatConversation,
  getChatConversation,
  getChatConversations,
} from "../services/rag.service";

export const chat = async (req: Request, res: Response) => {
  const anyReq = req as any;
  const user = anyReq.userRecord;
  if (!user) return res.status(401).json({ message: "Unauthorized" });

  const { question, history, documentIds, conversationId } = req.body;
  if (typeof question !== "string" || !question.trim()) {
    return res.status(400).json({ message: "Question is required" });
  }
  if (history && !Array.isArray(history)) {
    return res.status(400).json({ message: "History must be an array" });
  }
  if (documentIds && !Array.isArray(documentIds)) {
    return res.status(400).json({ message: "documentIds must be an array" });
  }
  if (conversationId && typeof conversationId !== "string") {
    return res.status(400).json({ message: "conversationId must be a string" });
  }

  try {
    const boundedHistory = Array.isArray(history)
      ? history
          .map((message: unknown) => {
            if (typeof message !== "object" || message === null) return null;
            const candidate = message as {
              role?: unknown;
              content?: unknown;
            };
            if (
              (candidate.role !== "user" && candidate.role !== "assistant") ||
              typeof candidate.content !== "string"
            ) {
              return null;
            }
            return {
              role: candidate.role,
              content: candidate.content,
            };
          })
          .filter(
            (
              message
            ): message is { role: "user" | "assistant"; content: string } =>
              message !== null
          )
          .slice(-4)
      : [];

    const result = await chatWithDocuments(
      user.id,
      question.trim(),
      boundedHistory,
      documentIds,
      conversationId
    );
    return res.json(result);
  } catch (error: any) {
    console.error("[chat] RAG request failed:", error?.stack || error?.message);
    return res.status(502).json({ message: error?.message || "Chat request failed" });
  }
};

export const listConversations = async (req: Request, res: Response) => {
  const anyReq = req as any;
  const user = anyReq.userRecord;
  if (!user) return res.status(401).json({ message: "Unauthorized" });

  try {
    return res.json(await getChatConversations(user.id));
  } catch (error: any) {
    console.error("[chat] Conversation list failed:", error?.message);
    return res.status(500).json({ message: "Unable to load conversations" });
  }
};

export const getConversation = async (req: Request, res: Response) => {
  const anyReq = req as any;
  const user = anyReq.userRecord;
  if (!user) return res.status(401).json({ message: "Unauthorized" });

  try {
    const conversation = await getChatConversation(
      user.id,
      String(req.params.id)
    );
    if (!conversation) return res.status(404).json({ message: "Conversation not found" });
    return res.json(conversation);
  } catch (error: any) {
    console.error("[chat] Conversation load failed:", error?.message);
    return res.status(500).json({ message: "Unable to load conversation" });
  }
};

export const deleteConversation = async (req: Request, res: Response) => {
  const anyReq = req as any;
  const user = anyReq.userRecord;
  if (!user) return res.status(401).json({ message: "Unauthorized" });

  try {
    const deleted = await deleteChatConversation(
      user.id,
      String(req.params.id)
    );
    if (!deleted) {
      return res.status(404).json({ message: "Conversation not found" });
    }
    return res.json({ deleted: true });
  } catch (error: any) {
    console.error("[chat] Conversation delete failed:", error?.message);
    return res.status(500).json({ message: "Unable to delete conversation" });
  }
};
