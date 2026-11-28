import prisma from "../src/services/prisma.service";
import { indexDocumentText } from "../src/services/rag.service";

async function main() {
  const documents = await prisma.document.findMany({
    where: {
      processingStatus: "completed",
      extractedText: { not: null },
    },
  });

  let indexed = 0;
  for (const document of documents) {
    if (!document.extractedText) continue;
    await prisma.documentChunk.deleteMany({
      where: { documentId: document.id },
    });
    await indexDocumentText(
      document.id,
      document.userId,
      document.extractedText
    );
    indexed++;
  }

  console.log(`Indexed ${indexed} document(s) for RAG`);
  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error("RAG backfill failed:", error?.message || error);
  await prisma.$disconnect();
  process.exit(1);
});
