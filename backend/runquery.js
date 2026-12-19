import readline from "readline";
import { resolveQueryEntities } from "./entityResolver.js";
import classifyquery from "./queryclassifier.js";
import { handlegraphquery } from "./GraphHandler.js";
import { handleSimilarityQuery } from "./similarityhandler.js";
import { closeConnections } from "./config.js";

async function processQuery(query) {
  console.log("\n[1] Resolving query entities...");
  const resolved = await resolveQueryEntities(query);

  console.log("\n[2] Classifying query intent...");
  const classification = await classifyquery(query, resolved);
  console.log(`   Type: ${classification.type} | Reason: ${classification.reasoning}`);

  console.log("\n[3] Executing query against Knowledge Graph & Vector DB...");
  let answer;
  if (classification.type === "similarity") {
    answer = await handleSimilarityQuery(query, resolved);
  } else {
    answer = await handlegraphquery(query, resolved);
  }

  console.log("\n--- AURA RESPONSE ---");
  console.log(answer);
  console.log("---------------------\n");
  return answer;
}

async function startCLI() {
  console.log("==========================================");
  console.log("   AURA CINEMATIC AI ASSISTANT (CLI)      ");
  console.log('   Type your question. Type "exit" to quit');
  console.log("==========================================\n");

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const ask = () => {
    rl.question("You: ", async (input) => {
      const query = input.trim();

      if (query.toLowerCase() === "exit") {
        rl.close();
        await closeConnections();
        process.exit(0);
      }

      if (!query) {
        ask();
        return;
      }

      try {
        await processQuery(query);
      } catch (err) {
        console.error("Error:", err.message);
      }

      ask();
    });
  };

  ask();
}

// If executed directly
if (process.argv[1]?.endsWith("runquery.js")) {
  startCLI();
}

export { processQuery };
