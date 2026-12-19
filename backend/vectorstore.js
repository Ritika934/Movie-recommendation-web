import fs from "fs";
import { parsePDF } from "./pdfparser.js";
import { embedText, pineconeIndex } from "./config.js";

const LOCAL_VECTORS_FILE = "./movie_vectors.json";

function cosineSimilarity(vecA, vecB) {
  let dot = 0.0;
  let normA = 0.0;
  let normB = 0.0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function buildvectorstore(pdfpath = "./real_movies_dataset.pdf", maxEmbeddings = 100) {
  console.log("\n[Vector Store] Starting Vector DB indexing...");
  const movies = await parsePDF(pdfpath);

  const vectors = [];
  const limit = Math.min(movies.length, maxEmbeddings);
  console.log(`[Vector Store] Embedding top ${limit} movies with Gemini 1024-dim embeddings...`);

  for (let i = 0; i < limit; i++) {
    const m = movies[i];
    const textChunk = `Movie Title: ${m.movie.title}\nRelease Year: ${m.movie.year}\nDirector: ${m.director.name}\nActors: ${m.actors.join(", ")}\nGenres: ${m.genres.join(", ")}\nThemes: ${m.themes.join(", ")}\nAwards: ${m.awards.join(", ")}`;

    try {
      const embedding = await embedText(textChunk);
      vectors.push({
        id: `movie-${i}`,
        values: embedding,
        metadata: {
          title: m.movie.title,
          year: m.movie.year,
          director: m.director.name,
          genres: m.genres,
          themes: m.themes,
          text: textChunk,
        },
      });

      if ((i + 1) % 10 === 0 || i === limit - 1) {
        console.log(`[Vector Store] Embedded ${i + 1}/${limit} movies...`);
      }

      // Small delay to be polite to free API rate limits (15 requests/min)
      await new Promise((r) => setTimeout(r, 600));
    } catch (err) {
      console.warn(`[Vector Store] Failed embedding for ${m.movie.title}: ${err.message}`);
      if (err.message?.includes("429")) {
        console.log("[Vector Store] Hit rate limit, waiting 15s...");
        await new Promise((r) => setTimeout(r, 15000));
      }
    }
  }

  // Save to local vectors JSON file
  fs.writeFileSync(LOCAL_VECTORS_FILE, JSON.stringify(vectors, null, 2), "utf8");
  console.log(`[Vector Store] Saved ${vectors.length} local vectors to ${LOCAL_VECTORS_FILE}`);

  // Upsert to Pinecone
  if (vectors.length > 0) {
    try {
      console.log(`[Vector Store] Upserting ${vectors.length} vectors into Pinecone...`);
      const BATCH_SIZE = 50;
      for (let i = 0; i < vectors.length; i += BATCH_SIZE) {
        const batch = vectors.slice(i, i + BATCH_SIZE);
        await pineconeIndex.upsert({ records: batch });
      }
      console.log("[Vector Store] Successfully synchronized vectors with Pinecone!");
    } catch (err) {
      console.warn(`[Vector Store] Pinecone sync notice: ${err.message}. Local vector store active.`);
    }
  }

  return vectors;
}

/**
 * Searches similar movies using Pinecone, with local vector store fallback
 */
async function searchSimilarMovies(query, topK = 10) {
  try {
    const queryVector = await embedText(query);

    // 1. Try Pinecone first
    try {
      const res = await pineconeIndex.query({
        vector: queryVector,
        topK: topK,
        includeMetadata: true,
      });

      if (res && res.matches && res.matches.length > 0) {
        return res.matches.map((m) => ({
          title: m.metadata?.title || m.id,
          score: m.score,
          metadata: m.metadata || {},
        }));
      }
    } catch (err) {
      console.warn("[Vector Search] Pinecone query notice:", err.message);
    }

    // 2. Fallback to local vector store
    if (fs.existsSync(LOCAL_VECTORS_FILE)) {
      const raw = fs.readFileSync(LOCAL_VECTORS_FILE, "utf8");
      const localVectors = JSON.parse(raw);
      const scored = localVectors.map((v) => ({
        title: v.metadata?.title || v.id,
        score: cosineSimilarity(queryVector, v.values),
        metadata: v.metadata || {},
      }));

      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, topK);
    }
  } catch (err) {
    console.error("[Vector Search] Error:", err.message);
  }
  return [];
}

export { buildvectorstore, searchSimilarMovies, cosineSimilarity };
