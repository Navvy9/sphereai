import prisma from "./prisma.service";

const PROCESSING_SERVICE_URL =
  process.env.DOCUMENT_PROCESSING_SERVICE_URL || "http://127.0.0.1:8001";
const embeddingCache = new Map<string, number[]>();
const MAX_EMBEDDING_CACHE_ITEMS = 100;

function cosineSimilarity(a: number[], b: number[]) {
  if (!a.length || a.length !== b.length) return -1;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function saveChatExchange(
  userId: string,
  conversationId: string | undefined,
  question: string,
  answer: string,
  sourceIds: string[]
) {
  let conversation = conversationId
    ? await prisma.chatConversation.findFirst({
        where: { id: conversationId, userId },
      })
    : null;

  if (!conversation) {
    conversation = await prisma.chatConversation.create({
      data: {
        userId,
        title: question.trim().slice(0, 80),
      },
    });
  }

  await prisma.chatMessage.createMany({
    data: [
      {
        conversationId: conversation.id,
        userId,
        role: "user",
        content: question,
        sourceIds: [],
      },
      {
        conversationId: conversation.id,
        userId,
        role: "assistant",
        content: answer,
        sourceIds,
      },
    ],
  });

  await prisma.chatConversation.update({
    where: { id: conversation.id },
    data: { updatedAt: new Date() },
  });

  return conversation.id;
}

export async function getChatConversations(userId: string) {
  return prisma.chatConversation.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 20,
    select: {
      id: true,
      title: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function getChatConversation(userId: string, conversationId: string) {
  return prisma.chatConversation.findFirst({
    where: { id: conversationId, userId },
    include: {
      messages: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          role: true,
          content: true,
          sourceIds: true,
          createdAt: true,
        },
      },
    },
  });
}

export async function deleteChatConversation(
  userId: string,
  conversationId: string
) {
  const conversation = await prisma.chatConversation.findFirst({
    where: { id: conversationId, userId },
    select: { id: true },
  });
  if (!conversation) return false;

  await prisma.chatConversation.delete({
    where: { id: conversation.id },
  });
  return true;
}

export async function indexDocumentText(
  documentId: string,
  userId: string,
  text: string
) {
  const response = await fetch(`${PROCESSING_SERVICE_URL}/index`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ documentId, text }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(result?.detail || "Document indexing failed");
  }

  await prisma.documentChunk.deleteMany({ where: { documentId } });
  await prisma.documentChunk.createMany({
    data: result.chunks.map((chunk: any) => ({
      documentId,
      userId,
      content: chunk.content,
      embedding: chunk.embedding,
      position: chunk.position,
    })),
  });
}

export async function chatWithDocuments(
  userId: string,
  question: string,
  history: Array<{ role: string; content: string }> = [],
  documentIds?: string[],
  conversationId?: string
) {
  const normalizedQuestion = question.trim().toLowerCase();
  const greetingOnly = /^(hi|hello|hey|thanks|thank you|good morning|good evening)[.!]?$/i.test(normalizedQuestion);
  if (greetingOnly) {
    const greeting = {
      answer: "Hello! Ask me a question about your uploaded documents.",
      sources: [],
    };
    const savedConversationId = await saveChatExchange(
      userId,
      conversationId,
      question,
      greeting.answer,
      []
    );
    return { ...greeting, conversationId: savedConversationId };
  }

  const stateDocuments = await prisma.document.findMany({
    where: {
      userId,
      ...(documentIds?.length ? { id: { in: documentIds } } : {}),
    },
    select: {
      id: true,
      fileName: true,
      originalFileName: true,
      updatedAt: true,
      processedAt: true,
    },
    orderBy: { id: "asc" },
  });
  const documentStateKey = stateDocuments
    .map((document) =>
      `${document.id}:${document.updatedAt.getTime()}:${document.processedAt?.getTime() || 0}`
    )
    .join("|");
  const scopedDocumentIds = stateDocuments.map((document) => document.id).sort();
  const questionKey = normalizedQuestion.replace(/\s+/g, " ");
  const now = new Date();
  const exactCache = await prisma.chatAnswerCache.findFirst({
    where: {
      userId,
      questionKey,
      documentStateKey,
      documentIds: { hasEvery: scopedDocumentIds },
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
  });
  if (exactCache) {
    const savedConversationId = await saveChatExchange(
      userId,
      conversationId,
      question,
      exactCache.answer,
      exactCache.sourceIds
    );
    const sourceDocuments = exactCache.sourceIds.length
      ? await prisma.document.findMany({
          where: { id: { in: exactCache.sourceIds }, userId },
          select: { id: true, fileName: true, originalFileName: true },
        })
      : [];
    return {
      answer: exactCache.answer,
      sources: sourceDocuments.map((document) => ({
        documentId: document.id,
        fileName: document.originalFileName || document.fileName,
      })),
      conversationId: savedConversationId,
    };
  }

  let questionEmbedding = embeddingCache.get(normalizedQuestion);
  if (!questionEmbedding) {
    const embedResponse = await fetch(`${PROCESSING_SERVICE_URL}/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: question }),
    });
    const embedResult = await embedResponse.json().catch(() => null);
    if (!embedResponse.ok) {
      throw new Error(embedResult?.detail || "Question embedding failed");
    }
    questionEmbedding = embedResult.embedding as number[];

    if (embeddingCache.size >= MAX_EMBEDDING_CACHE_ITEMS) {
      const oldestKey = embeddingCache.keys().next().value as string | undefined;
      if (oldestKey) embeddingCache.delete(oldestKey);
    }
    embeddingCache.set(normalizedQuestion, questionEmbedding);
  }

  const semanticCaches = await prisma.chatAnswerCache.findMany({
    where: {
      userId,
      documentStateKey,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const semanticMatch = semanticCaches
    .map((cache) => ({
      cache,
      score: cosineSimilarity(questionEmbedding, cache.embedding),
    }))
    .filter(({ cache, score }) =>
      score >= 0.97 &&
      (
        !cache.documentIds.length ||
        cache.documentIds.every((documentId) => scopedDocumentIds.includes(documentId))
      )
    )
    .sort((a, b) => b.score - a.score)[0];

  if (semanticMatch) {
    const { cache } = semanticMatch;
    const sourceDocuments = cache.sourceIds.length
      ? await prisma.document.findMany({
          where: { id: { in: cache.sourceIds }, userId },
          select: { id: true, fileName: true, originalFileName: true },
        })
      : [];
    const savedConversationId = await saveChatExchange(
      userId,
      conversationId,
      question,
      cache.answer,
      cache.sourceIds
    );
    return {
      answer: cache.answer,
      sources: sourceDocuments.map((document) => ({
        documentId: document.id,
        fileName: document.originalFileName || document.fileName,
      })),
      conversationId: savedConversationId,
    };
  }

  const chunks = await prisma.documentChunk.findMany({
    where: {
      userId,
      ...(documentIds?.length ? { documentId: { in: documentIds } } : {}),
    },
    include: {
      document: { select: { fileName: true, originalFileName: true } },
    },
  });

  const ranked = chunks
    .map((chunk) => ({
      chunk,
      score: cosineSimilarity(questionEmbedding, chunk.embedding),
    }))
    .sort((a, b) => b.score - a.score)
    .filter(({ score }) => score >= 0.28)
    .slice(0, 4);

  const seenContent = new Set<string>();
  const contexts = ranked
    .filter(({ chunk }) => {
      const signature = chunk.content.slice(0, 160);
      if (seenContent.has(signature)) return false;
      seenContent.add(signature);
      return true;
    })
    .map(({ chunk }) => ({
    documentId: chunk.documentId,
    fileName: chunk.document.originalFileName || chunk.document.fileName,
    content: chunk.content.slice(0, 800),
  }));

  const chatResponse = await fetch(`${PROCESSING_SERVICE_URL}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, contexts, history }),
  });
  const chatResult = await chatResponse.json().catch(() => null);
  if (!chatResponse.ok) {
    throw new Error(chatResult?.detail || "Chat request failed");
  }

  const sources = contexts.map((context) => ({
    documentId: context.documentId,
    fileName: context.fileName,
  }));

  const sourceIds = sources.map((source) => source.documentId);
  const savedConversationId = await saveChatExchange(
    userId,
    conversationId,
    question,
    chatResult.answer,
    sourceIds
  );

  await prisma.chatAnswerCache.deleteMany({
    where: {
      userId,
      questionKey,
      documentStateKey,
    },
  });
  await prisma.chatAnswerCache.create({
    data: {
      userId,
      questionKey,
      question,
      embedding: questionEmbedding,
      answer: chatResult.answer,
      sourceIds,
      documentIds: scopedDocumentIds,
      documentStateKey,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });

  return {
    answer: chatResult.answer,
    conversationId: savedConversationId,
    sources: sources.filter(
      (source, index) =>
        sources.findIndex((item) => item.documentId === source.documentId) === index
    ),
  };
}
