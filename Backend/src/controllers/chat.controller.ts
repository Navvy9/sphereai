import { Request, Response } from "express";
import { chatWithDocuments } from "../services/rag.service";

export const chat = async (req: Request, res: Response) => {
  const anyReq = req as any;
  const user = anyReq.userRecord;
  if (!user) return res.status(401).json({ message: "Unauthorized" });

  const { question, history, documentIds } = req.body;
  if (typeof question !== "string" || !question.trim()) {
    return res.status(400).json({ message: "Question is required" });
  }
  if (history && !Array.isArray(history)) {
    return res.status(400).json({ message: "History must be an array" });
  }
  if (documentIds && !Array.isArray(documentIds)) {
    return res.status(400).json({ message: "documentIds must be an array" });
  }

  try {
    const result = await chatWithDocuments(
      user.id,
      question.trim(),
      history,
      documentIds
    );
    return res.json(result);
  } catch (error: any) {
    console.error("[chat] RAG request failed:", error?.stack || error?.message);
    return res.status(502).json({ message: error?.message || "Chat request failed" });
  }
};
