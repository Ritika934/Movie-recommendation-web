import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { driver, localGraphEngine, pineconeIndex } from "./config.js";
import { resolveQueryEntities } from "./entityResolver.js";
import classifyquery from "./queryclassifier.js";
import { handlegraphquery } from "./GraphHandler.js";
import { handleSimilarityQuery } from "./similarityhandler.js";
import { searchSimilarMovies } from "./vectorstore.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const allowedOrigins = new Set(
  (
    process.env.CORS_ORIGINS ||
    "https://movie-recommendation-web-ten.vercel.app,https://frontend-jade-omega-66.vercel.app,http://localhost:5173,https://frontend-jade-omega-66.vercel.app,http://localhost:5173"
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
  })
);
app.use(express.json());


// Ensure local graph is loaded
localGraphEngine.loadFromFile();

// ── GET /api/stats ──
app.get("/api/stats", async (req, res) => {
  try {
    const stats = localGraphEngine.getStats();
    let pineconeCount = 25;
    try {
      const pStats = await pineconeIndex.describeIndexStats();
      pineconeCount = pStats.totalRecordCount || pineconeCount;
    } catch (e) {}

    res.json({
      success: true,
      stats: {
        ...stats,
        pineconeVectors: pineconeCount,
        model: "Gemini 2.5 Flash",
        embeddingDim: 1024,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get("/api/movies", async (req, res) => {
  try {
    const { genre, theme, search, limit = 50, page = 1, sortBy = "rating" } = req.query;
    let allMovies = Array.from(localGraphEngine.movies.values());

    
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      allMovies = allMovies.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.director.toLowerCase().includes(q) ||
          m.cast.some((a) => a.toLowerCase().includes(q)) ||
          m.genres.some((g) => g.toLowerCase().includes(q)) ||
          m.themes.some((t) => t.toLowerCase().includes(q))
      );
    }

    // Genre filter
    if (genre && genre !== "All") {
      const gLower = genre.toLowerCase();
      allMovies = allMovies.filter((m) =>
        m.genres.some((g) => g.toLowerCase() === gLower)
      );
    }

    // Theme filter
    if (theme && theme !== "All") {
      const tLower = theme.toLowerCase();
      allMovies = allMovies.filter((m) =>
        m.themes.some((t) => t.toLowerCase() === tLower)
      );
    }

    // Sorting
    if (sortBy === "rating") {
      allMovies.sort((a, b) => parseFloat(b.rating) - parseFloat(a.rating));
    } else if (sortBy === "year-desc") {
      allMovies.sort((a, b) => b.year - a.year);
    } else if (sortBy === "year-asc") {
      allMovies.sort((a, b) => a.year - b.year);
    } else if (sortBy === "title") {
      allMovies.sort((a, b) => a.title.localeCompare(b.title));
    }

    const totalCount = allMovies.length;
    const l = parseInt(limit, 10);
    const p = parseInt(page, 10);
    const startIndex = (p - 1) * l;
    const paginated = allMovies.slice(startIndex, startIndex + l);

    res.json({
      success: true,
      totalCount,
      page: p,
      totalPages: Math.ceil(totalCount / l),
      count: paginated.length,
      movies: paginated,
    });
  } catch (err) {
    console.error("Error fetching movies:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/movie/:title ──
app.get("/api/movie/:title", async (req, res) => {
  try {
    const title = decodeURIComponent(req.params.title).toLowerCase().trim();
    const movie = localGraphEngine.movies.get(title);

    if (!movie) {
      return res.status(404).json({ success: false, error: "Movie not found" });
    }

    // Build sub-graph nodes & links for visual diagram
    const nodes = [{ id: movie.title, label: movie.title, type: "Movie", year: movie.year }];
    const links = [];

    // Director
    if (movie.director) {
      nodes.push({ id: movie.director, label: movie.director, type: "Director" });
      links.push({ source: movie.director, target: movie.title, label: "DIRECTED" });
    }

    // Cast
    movie.cast.forEach((actor) => {
      nodes.push({ id: actor, label: actor, type: "Actor" });
      links.push({ source: actor, target: movie.title, label: "ACTED_IN" });
    });

    // Genres
    movie.genres.forEach((genre) => {
      nodes.push({ id: genre, label: genre, type: "Genre" });
      links.push({ source: movie.title, target: genre, label: "BELONGS_TO" });
    });

    // Themes
    movie.themes.forEach((th) => {
      nodes.push({ id: th, label: th, type: "Theme" });
      links.push({ source: movie.title, target: th, label: "EXPLORES" });
    });

    // Awards
    movie.awards.forEach((aw) => {
      nodes.push({ id: aw, label: aw, type: "Award" });
      links.push({ source: movie.title, target: aw, label: "WON" });
    });

    res.json({
      success: true,
      movie,
      graph: { nodes, links },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Helper: Hybrid GraphDB + Pinecone Recommendations ──
async function getHybridRecommendations(targetMovie, limit = 8) {
  const targetTitleLower = targetMovie.title.toLowerCase().trim();
  const targetActors = new Set(targetMovie.cast.map((a) => a.toLowerCase()));
  const targetGenres = new Set(targetMovie.genres.map((g) => g.toLowerCase()));
  const targetThemes = new Set(targetMovie.themes.map((t) => t.toLowerCase()));
  const targetDirector = (targetMovie.director || "").toLowerCase();

  const scoreMap = new Map();

  // 1. GraphDB neighborhood scoring
  for (const candidate of localGraphEngine.movies.values()) {
    if (candidate.title.toLowerCase().trim() === targetTitleLower) continue;

    let graphScore = 0;
    const reasons = [];

    if (targetDirector && candidate.director.toLowerCase() === targetDirector) {
      graphScore += 5;
      reasons.push(`Same Director: ${candidate.director}`);
    }

    const sharedActors = candidate.cast.filter((a) => targetActors.has(a.toLowerCase()));
    if (sharedActors.length > 0) {
      graphScore += sharedActors.length * 3;
      reasons.push(`Shared Actors: ${sharedActors.slice(0, 2).join(", ")}`);
    }

    const sharedThemes = candidate.themes.filter((t) => targetThemes.has(t.toLowerCase()));
    if (sharedThemes.length > 0) {
      graphScore += sharedThemes.length * 2.5;
      reasons.push(`Shared Themes: ${sharedThemes.slice(0, 2).join(", ")}`);
    }

    const sharedGenres = candidate.genres.filter((g) => targetGenres.has(g.toLowerCase()));
    if (sharedGenres.length > 0) {
      graphScore += sharedGenres.length * 1.5;
      if (reasons.length === 0) {
        reasons.push(`Genre: ${sharedGenres.slice(0, 2).join(", ")}`);
      }
    }

    if (graphScore > 0) {
      scoreMap.set(candidate.title.toLowerCase().trim(), {
        movie: candidate,
        graphScore,
        vectorScore: 0,
        reasons,
      });
    }
  }

  // 2. Pinecone semantic similarity scoring
  try {
    const vectorQuery = `${targetMovie.title} ${targetMovie.director} ${targetMovie.genres.join(" ")} ${targetMovie.themes.join(" ")}`;
    const vectorMatches = await searchSimilarMovies(vectorQuery, 10);

    for (const vm of vectorMatches) {
      const key = (vm.title || "").toLowerCase().trim();
      if (!key || key === targetTitleLower) continue;
      const movieObj = localGraphEngine.movies.get(key);
      if (!movieObj) continue;

      const existing = scoreMap.get(key) || {
        movie: movieObj,
        graphScore: 0,
        vectorScore: 0,
        reasons: [],
      };
      existing.vectorScore = (vm.score || 0.7) * 10;
      scoreMap.set(key, existing);
    }
  } catch (err) {
    console.warn("[Hybrid Rec] Vector search notice:", err.message);
  }

  // 3. Rank by combined GraphDB + Pinecone score
  return Array.from(scoreMap.values())
    .sort((a, b) => {
      const totalA = a.graphScore + a.vectorScore + parseFloat(a.movie.rating) * 0.1;
      const totalB = b.graphScore + b.vectorScore + parseFloat(b.movie.rating) * 0.1;
      return totalB - totalA;
    })
    .slice(0, limit)
    .map((entry) => ({
      ...entry.movie,
      matchReasons: entry.reasons.slice(0, 3),
    }));
}

// ── Helper: Extract clickable movie cards for any search/query ──
function collectQueryMovieCards(query, answer = "", resolvedEntities = [], vectorMatches = []) {
  const scores = new Map();
  const qLower = query.toLowerCase().trim();
  const stopWords = new Set(["the", "and", "for", "with", "like", "movies", "movie", "films", "film", "show", "find", "best", "good", "recommend", "me", "that", "about", "who", "what", "won", "directed", "by", "from", "are", "all"]);
  const tokens = qLower.split(/\s+/).filter((t) => t.length > 2 && !stopWords.has(t));

  const addScore = (movie, points) => {
    if (!movie) return;
    const key = movie.title.toLowerCase().trim();
    const prev = scores.get(key) || { movie, score: 0 };
    prev.score += points;
    scores.set(key, prev);
  };

  // 1. Movies explicitly named in AI answer
  if (answer) {
    const answerLower = answer.toLowerCase();
    for (const movie of localGraphEngine.movies.values()) {
      const tLower = movie.title.toLowerCase().trim();
      if (tLower.length >= 3 && answerLower.includes(tLower)) {
        addScore(movie, 12);
      }
    }
  }

  // 2. Vector matches from Pinecone / local vectors
  for (const vm of vectorMatches) {
    const key = (vm.title || "").toLowerCase().trim();
    const movie = localGraphEngine.movies.get(key);
    if (movie) addScore(movie, 8 + (vm.score || 0.5) * 4);
  }

  // 3. Resolved Graph Entities
  for (const ent of resolvedEntities) {
    const nameLower = (ent.nodeName || "").toLowerCase().trim();
    if (ent.label === "Movie") {
      const m = localGraphEngine.movies.get(nameLower);
      if (m) addScore(m, 15);
    } else if (ent.label === "Director") {
      const d = localGraphEngine.directors.get(nameLower);
      d?.movies.forEach((title) => addScore(localGraphEngine.movies.get(title.toLowerCase().trim()), 9));
    } else if (ent.label === "Actor") {
      const a = localGraphEngine.actors.get(nameLower);
      a?.movies.forEach((title) => addScore(localGraphEngine.movies.get(title.toLowerCase().trim()), 9));
    } else if (ent.label === "Genre") {
      const g = localGraphEngine.genres.get(nameLower);
      g?.movies.forEach((title) => addScore(localGraphEngine.movies.get(title.toLowerCase().trim()), 4));
    } else if (ent.label === "Theme") {
      const t = localGraphEngine.themes.get(nameLower);
      t?.movies.forEach((title) => addScore(localGraphEngine.movies.get(title.toLowerCase().trim()), 6));
    }
  }

  // 4. Direct title / cast / director / theme / award matching
  for (const movie of localGraphEngine.movies.values()) {
    const titleLower = movie.title.toLowerCase();
    if (titleLower === qLower) {
      addScore(movie, 50);
    } else if (titleLower.includes(qLower)) {
      addScore(movie, 22);
    } else if (tokens.length > 0) {
      let tokenHits = 0;
      const haystack = [
        movie.title,
        movie.director,
        ...movie.cast,
        ...movie.genres,
        ...movie.themes,
        ...movie.awards,
      ]
        .join(" ")
        .toLowerCase();

      for (const tok of tokens) {
        if (haystack.includes(tok)) tokenHits++;
      }
      if (tokenHits > 0) {
        addScore(movie, tokenHits * 4);
      }
    }
  }

  return Array.from(scores.values())
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return parseFloat(b.movie.rating) - parseFloat(a.movie.rating);
    })
    .slice(0, 16)
    .map((x) => x.movie);
}

// ── GET /api/recommendations/:title (Pinecone + GraphDB hybrid) ──
app.get("/api/recommendations/:title", async (req, res) => {
  try {
    const title = decodeURIComponent(req.params.title).toLowerCase().trim();
    const movie = localGraphEngine.movies.get(title);
    if (!movie) {
      return res.status(404).json({ success: false, error: "Movie not found" });
    }

    const recommendations = await getHybridRecommendations(movie, 8);
    res.json({
      success: true,
      sourceMovie: movie.title,
      recommendations,
    });
  } catch (err) {
    console.error("[Recommendations Error]:", err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/query (AI natural language query assistant + matching cards) ──
app.post("/api/query", async (req, res) => {
  try {
    const { query } = req.body;
    if (!query) return res.status(400).json({ error: "Query is required" });

    console.log(`\n[API Query] Incoming: "${query}"`);

    let resolved = { entities: [] };
    let classification = { type: "hybrid", reasoning: "Graph + Vector discovery" };
    let answer = "";

    try {
      resolved = await resolveQueryEntities(query);
      classification = await classifyquery(query, resolved);
      console.log(`[API Query] Intent: ${classification.type} | Reasoning: ${classification.reasoning}`);

      if (classification.type === "similarity") {
        answer = await handleSimilarityQuery(query, resolved);
      } else {
        answer = await handlegraphquery(query, resolved);
      }
    } catch (aiErr) {
      console.warn("[API Query] AI pipeline fallback notice:", aiErr.message);
      answer = `Showing the closest matching films from the knowledge graph and semantic index for "${query}".`;
    }

    // Clean any leftover markdown asterisks/hashes and keep reply concise
    answer = String(answer || "")
      .replace(/\*\*/g, "")
      .replace(/\*/g, "")
      .replace(/^#+\s*/gm, "")
      .replace(/^\s*[-•]\s+/gm, "")
      .replace(/\n{2,}/g, " ")
      .trim();

    let vectorMatches = [];
    try {
      vectorMatches = await searchSimilarMovies(query, 8);
    } catch {}

    const matchedMovies = collectQueryMovieCards(
      query,
      answer,
      resolved.entities || [],
      vectorMatches
    );

    res.json({
      success: true,
      query,
      resolvedEntities: resolved.entities || [],
      classification: classification.type,
      reasoning: classification.reasoning,
      answer,
      movies: matchedMovies,
    });
  } catch (err) {
    console.error("[API Error]:", err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/path (Six Degrees of Separation) ──
app.post("/api/path", async (req, res) => {
  try {
    const { fromName, toName } = req.body;
    if (!fromName || !toName) {
      return res.status(400).json({ error: "fromName and toName are required" });
    }

    const pathRes = localGraphEngine.findShortestPath(fromName, toName, 6);

    if (!pathRes) {
      return res.json({
        found: false,
        message: `No connection found between "${fromName}" and "${toName}" within 6 degrees of separation.`,
      });
    }

    res.json({
      found: true,
      pathNodes: pathRes.pathNodes,
      pathRels: pathRes.pathRels,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/genres & /api/themes ──
app.get("/api/meta", (req, res) => {
  const genres = Array.from(localGraphEngine.genres.values()).map((g) => ({
    name: g.name,
    count: g.movies.length,
  }));
  const themes = Array.from(localGraphEngine.themes.values())
    .map((t) => ({ name: t.name, count: t.movies.length }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 25);

  res.json({
    success: true,
    genres: genres.sort((a, b) => b.count - a.count),
    themes,
  });
});

app.use((req, res) => {
  res.status(404).json({ success: false, error: "API route not found" });
});

const server = app.listen(PORT, () => {
  console.log(`\n======================================================`);
  console.log(`  AURA CINEMATIC FRONTEND & BACKEND RUNNING:`);
  console.log(`  URL: http://localhost:${PORT}`);
  console.log(`  Total Movies Loaded: ${localGraphEngine.movies.size}`);
  console.log(`======================================================\n`);
});

// Keep process active in background
setInterval(() => {}, 1000 * 60 * 60);
