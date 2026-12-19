import dotenv from "dotenv";
import neo4j from "neo4j-driver";
import { Pinecone } from "@pinecone-database/pinecone";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { GoogleGenAI } from "@google/genai";
import { localGraphEngine } from "./localGraphEngine.js";

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY || "";
const pineconeKey = (process.env.PINECONE_API_KEY || "").trim();

// ── Neo4j Native Driver ──
let rawNeo4jDriver = null;
let neo4jAvailable = false;

try {
  if (process.env.NEO4J_URI && process.env.NEO4J_USERNAME && process.env.NEO4J_PASSWORD) {
    rawNeo4jDriver = neo4j.driver(
      process.env.NEO4J_URI,
      neo4j.auth.basic(process.env.NEO4J_USERNAME, process.env.NEO4J_PASSWORD),
      { connectionTimeout: 4000, maxConnectionLifetime: 5000 }
    );
  }
} catch (err) {
  console.warn("[Config] Neo4j initialization notice:", err.message);
}

// ── Robust Hybrid Driver Adapter ──
// Seamlessly delegates to Neo4j if available, or LocalGraphEngine if offline
const driver = {
  session(opts = {}) {
    let neoSession = null;
    if (neo4jAvailable && rawNeo4jDriver) {
      try {
        neoSession = rawNeo4jDriver.session(opts);
      } catch (e) {
        neoSession = null;
      }
    }

    return {
      async run(query, params = {}) {
        if (neoSession) {
          try {
            return await neoSession.run(query, params);
          } catch (err) {
            neo4jAvailable = false;
            // Fall through to local graph engine
          }
        }
        return await localGraphEngine.runCypher(query, params);
      },
      async executeWrite(transactionWork) {
        if (neoSession) {
          try {
            return await neoSession.executeWrite(transactionWork);
          } catch (err) {
            neo4jAvailable = false;
          }
        }
        // Local fallback write transaction mock
        const mockTx = {
          run: async (q, p) => localGraphEngine.runCypher(q, p),
        };
        return await transactionWork(mockTx);
      },
      async close() {
        if (neoSession) {
          try {
            await neoSession.close();
          } catch (e) {}
        }
      },
    };
  },
  async close() {
    if (rawNeo4jDriver) {
      try {
        await rawNeo4jDriver.close();
      } catch (e) {}
    }
  },
};

// Quick background check if Neo4j is online
(async () => {
  if (rawNeo4jDriver) {
    try {
      await rawNeo4jDriver.verifyConnectivity();
      neo4jAvailable = true;
      console.log("[Config] Neo4j Aura Cloud Connected!");
    } catch (err) {
      neo4jAvailable = false;
      console.log("[Config] Neo4j Aura offline/sleeping — Activated High-Performance Embedded Graph Engine.");
    }
  }
})();

// ── Pinecone Vector Store ──
const pinecone = new Pinecone({ apiKey: pineconeKey });
const pineconeIndex = pinecone.index(process.env.PINECONE_INDEX_NAME || "movie-recommendation");

// ── Gemini LLM ──
const llm = new ChatGoogleGenerativeAI({
  model: "gemini-2.5-flash",
  apiKey: apiKey,
  temperature: 0.1,
  maxRetries: 2,
});

// ── Gemini GenAI SDK ──
const genai = new GoogleGenAI({ apiKey: apiKey });

/**
 * Embeds a single text using gemini-embedding-001 with 1024 dimensions
 * matching the Pinecone index dimension.
 */
async function embedText(text) {
  const response = await genai.models.embedContent({
    model: "gemini-embedding-001",
    contents: text,
    config: { outputDimensionality: 1024 },
  });
  return response.embeddings[0].values;
}

/**
 * Embeds multiple texts in batch
 */
async function embedTexts(texts) {
  const response = await genai.models.embedContent({
    model: "gemini-embedding-001",
    contents: texts,
    config: { outputDimensionality: 1024 },
  });
  return response.embeddings.map((e) => e.values);
}

async function closeConnections() {
  await driver.close();
  console.log(" All connections closed.");
}

export {
  driver,
  pinecone,
  pineconeIndex,
  llm,
  genai,
  embedText,
  embedTexts,
  closeConnections,
  localGraphEngine,
};
