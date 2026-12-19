import { extractAllEntities } from "./EntityExtractionPipeline.js";
import { buildvectorstore } from "./vectorstore.js";
import { buildGraph } from "./graphbuilder.js";
import { closeConnections } from "./config.js";

const pdfpath = "./real_movies_dataset.pdf";

async function runIndexing(pdfpath) {
  console.log("=========================================");
  console.log("   CINEMATIC GRAPH-RAG INDEXING SYSTEM   ");
  console.log("=========================================");

  try {
    const starttime = Date.now();

    console.log("\n[1/3] Extracting movie entities from dataset...");
    const entities = await extractAllEntities(pdfpath);
    console.log(`✓ Extracted ${entities.length} movie entities.`);

    console.log("\n[2/3] Building Knowledge Graph Database...");
    await buildGraph(entities);
    console.log("✓ Knowledge Graph built and saved.");

    console.log("\n[3/3] Building Vector DB & Embeddings (Gemini 1024-dim)...");
    await buildvectorstore(pdfpath, 25);
    console.log("✓ Vector Store built and synchronized.");

    const elapsed = ((Date.now() - starttime) / 1000).toFixed(1);
    console.log("\n=========================================");
    console.log(`✓ ALL INDEXING COMPLETED IN ${elapsed}s!`);
    console.log("=========================================");
  } catch (err) {
    console.error(`\n❌ Indexing Failed: ${err.message}`, err);
  } finally {
    await closeConnections();
  }
}

runIndexing(pdfpath);
