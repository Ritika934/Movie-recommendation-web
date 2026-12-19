import {driver, pineconeIndex, llm, embedText, closeConnections} from "./config.js";

async function testConnections() {
  console.log("Testing all connections...\n");

  try {
    const session = driver.session();
    const result = await session.run("RETURN 'Neo4j Connected!' AS message");
    console.log("Neo4j:", result.records[0].get("message"));
    await session.close();
  } catch (err) {
    console.error(" Neo4j:", err.message);
  }

  try {
    const stats = await pineconeIndex.describeIndexStats();
    console.log("Pinecone: Connected | Vectors:", stats.totalRecordCount || 0);
  } catch (err) {
    console.error("Pinecone:", err.message);
  }

  try {
    const response = await llm.invoke("Say 'Gemini Connected!' and nothing else.");
    console.log(" Gemini LLM:", response.content.trim());
  } catch (err) {
    console.error("Gemini LLM:", err.message);
  }

 
  try {
    const vector = await embedText("test");
    console.log("Gemini Embeddings (gemini-embedding-001): Dimension =", vector.length);
    if (vector.length !== 1024) {
      console.warn("Expected 1024 dimensions, got", vector.length);
    } else {
      console.log(" Gemini Embeddings: Verified 1024 dimensions (Matches Pinecone Index)");
    }
  } catch (err) {
    console.error("Gemini Embeddings:", err.message);
  }

  await closeConnections();
}
testConnections();