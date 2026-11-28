import prisma from "./prisma.service";

const PROCESSING_SERVICE_URL =
  process.env.DOCUMENT_PROCESSING_SERVICE_URL || "http://127.0.0.1:8001";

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
  documentIds?: string[]
) {
  const embedResponse = await fetch(`${PROCESSING_SERVICE_URL}/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: question }),
  });
  const embedResult = await embedResponse.json().catch(() => null);
  if (!embedResponse.ok) {
    throw new Error(embedResult?.detail || "Question embedding failed");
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
      score: cosineSimilarity(embedResult.embedding, chunk.embedding),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const contexts = ranked.map(({ chunk }) => ({
    documentId: chunk.documentId,
    fileName: chunk.document.originalFileName || chunk.document.fileName,
    content: chunk.content,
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

  return {
    answer: chatResult.answer,
    sources: sources.filter(
      (source, index) =>
        sources.findIndex((item) => item.documentId === source.documentId) === index
    ),
  };
}
