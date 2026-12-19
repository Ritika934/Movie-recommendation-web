import { llm, embedText, driver } from "./config.js";
import { searchSimilarMovies } from "./vectorstore.js";

async function getMovieGenre(movietitle) {
  const session = driver.session({ defaultAccessMode: "READ" });
  try {
    const result = await session.run(
      `MATCH (m:Movie)-[:BELONGS_TO]->(g:Genre)
       WHERE toLower(m.title) = toLower($title)
       RETURN g.name AS genre`,
      { title: movietitle }
    );
    return result.records.map((r) => r.get("genre"));
  } finally {
    await session.close();
  }
}

async function getMovieTheme(movietitle) {
  const session = driver.session({ defaultAccessMode: "READ" });
  try {
    const result = await session.run(
      `MATCH (m:Movie)-[:EXPLORES]->(t:Theme)
       WHERE toLower(m.title) = toLower($title)
       RETURN t.name AS theme`,
      { title: movietitle }
    );
    return result.records.map((r) => r.get("theme"));
  } finally {
    await session.close();
  }
}

async function fallbackVectorSearch(query) {
  const matches = await searchSimilarMovies(query, 6);
  if (matches.length === 0) {
    return "I couldn't find close cinematic matches in the vector database for this query.";
  }

  const prompt = `The user asked: "${query}"
Based on our vector similarity search, here are candidate matching films:
${JSON.stringify(matches, null, 2)}

Provide a brief, crisp recommendation (2 to 3 short sentences maximum) explaining why these films match the query. Use plain text ONLY — do NOT use markdown asterisks (*), bold (**), hashes (#), or bullet symbols. Do not mention vectors or databases.`;

  const response = await llm.invoke([
    {
      role: "system",
      content:
        "You are AURA, a concise film curator. Write short 2-3 sentence plain-text replies with zero asterisks or markdown symbols.",
    },
    { role: "human", content: prompt },
  ]);

  let content = response.content;
  if (Array.isArray(content)) {
    content = content
      .filter((b) => typeof b === "string" || b.type === "text")
      .map((b) => (typeof b === "string" ? b : b.text))
      .join("\n");
  }
  return content.trim();
}

async function handleSimilarityQuery(query, resolvedentity) {
  const movieEntity = resolvedentity?.entities?.find((e) => e.label === "Movie");
  if (!movieEntity) {
    console.log("[Similarity] No specific movie entity resolved, using semantic vector search");
    return await fallbackVectorSearch(query);
  }

  const movieName = movieEntity.nodeName;
  const sourceGenre = await getMovieGenre(movieName);
  const sourceTheme = await getMovieTheme(movieName);

  const similarMatches = await searchSimilarMovies(`${movieName} ${sourceGenre.join(" ")} ${sourceTheme.join(" ")}`, 8);

  const prompt = `The user asked for movies similar to "${movieName}".
Origin Film Context:
- Genres: ${sourceGenre.join(", ") || "General"}
- Themes: ${sourceTheme.join(", ") || "Diverse"}

Candidate Similar Movies from Knowledge Base:
${JSON.stringify(similarMatches.filter((m) => m.title.toLowerCase() !== movieName.toLowerCase()).slice(0, 5), null, 2)}

Craft a brief, engaging 2 to 3 sentence plain-text recommendation explaining why these films pair well with "${movieName}". Do NOT use any asterisks (*), bold (**), or markdown bullet symbols.`;

  const response = await llm.invoke([
    {
      role: "system",
      content:
        "You are AURA, a concise movie curator. Reply in 2-3 plain-text sentences with zero asterisks or markdown symbols.",
    },
    { role: "human", content: prompt },
  ]);

  let content = response.content;
  if (Array.isArray(content)) {
    content = content
      .filter((b) => typeof b === "string" || b.type === "text")
      .map((b) => (typeof b === "string" ? b : b.text))
      .join("\n");
  }
  return content.trim();
}

export { handleSimilarityQuery, fallbackVectorSearch };
