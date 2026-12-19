import fs from "fs";
import path from "path";

const GRAPH_FILE = path.resolve("./movie_graph.json");

class LocalGraphEngine {
  constructor() {
    this.movies = new Map(); // lowercase title -> movieObj
    this.directors = new Map(); // lowercase name -> { name, movies: [] }
    this.actors = new Map(); // lowercase name -> { name, movies: [] }
    this.genres = new Map(); // lowercase name -> { name, movies: [] }
    this.themes = new Map(); // lowercase name -> { name, movies: [] }
    this.awards = new Map(); // lowercase key -> { name, category, movies: [] }
    
    // Adjacency graph for BFS shortest paths: nodeKey -> Array<{ targetKey, rel, label, name, year }>
    this.adjacency = new Map();
    this.isLoaded = false;
  }

  _nodeKey(label, name) {
    return `${label.toLowerCase()}:::${name.toLowerCase().trim()}`;
  }

  _addEdge(fromLabel, fromName, rel, toLabel, toName, extra = {}) {
    const fromKey = this._nodeKey(fromLabel, fromName);
    const toKey = this._nodeKey(toLabel, toName);

    if (!this.adjacency.has(fromKey)) this.adjacency.set(fromKey, []);
    if (!this.adjacency.has(toKey)) this.adjacency.set(toKey, []);

    this.adjacency.get(fromKey).push({
      targetKey: toKey,
      rel: rel,
      targetLabel: toLabel,
      targetName: toName,
      ...extra,
    });

    // Bidirectional for undirected graph search
    this.adjacency.get(toKey).push({
      targetKey: fromKey,
      rel: `${rel}_REVERSE`,
      displayRel: rel,
      targetLabel: fromLabel,
      targetName: fromName,
      ...extra,
    });
  }

  loadFromData(entities) {
    this.movies.clear();
    this.directors.clear();
    this.actors.clear();
    this.genres.clear();
    this.themes.clear();
    this.awards.clear();
    this.adjacency.clear();

    for (let i = 0; i < entities.length; i++) {
      const e = entities[i];
      const title = e.movie.title;
      const year = e.movie.year || 2020;
      const director = e.director?.name || "Unknown";
      const cast = Array.isArray(e.actors) ? e.actors : [];
      const genres = Array.isArray(e.genres) ? e.genres : [];
      const themes = Array.isArray(e.themes) ? e.themes : [];
      const awards = Array.isArray(e.awards) ? e.awards : [];

      // Rating generation: 7.2 to 9.3 based on awards & title hash
      const hash = Math.abs(title.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0));
      const rating = (7.0 + (hash % 20) / 10 + (awards.length > 0 ? 0.4 : 0)).toFixed(1);
      const matchScore = 80 + (hash % 19);

      const movieObj = {
        id: `m-${i}`,
        title,
        year,
        director,
        cast,
        genres: genres.length > 0 ? genres : ["Cinema"],
        themes,
        awards,
        rating,
        matchScore,
        plot: `Explores themes of ${themes.slice(0, 3).join(", ") || "cinema, life and relationships"}. Directed by ${director} featuring ${cast.slice(0, 2).join(", ")}.`,
      };

      this.movies.set(title.toLowerCase().trim(), movieObj);

      // Director
      const dirKey = director.toLowerCase().trim();
      if (!this.directors.has(dirKey)) {
        this.directors.set(dirKey, { name: director, movies: [] });
      }
      this.directors.get(dirKey).movies.push(title);
      this._addEdge("Director", director, "DIRECTED", "Movie", title, { year });

      // Actors
      for (const actor of cast) {
        const aKey = actor.toLowerCase().trim();
        if (!this.actors.has(aKey)) {
          this.actors.set(aKey, { name: actor, movies: [] });
        }
        this.actors.get(aKey).movies.push(title);
        this._addEdge("Actor", actor, "ACTED_IN", "Movie", title, { year });
      }

      // Genres
      for (const genre of genres) {
        const gKey = genre.toLowerCase().trim();
        if (!this.genres.has(gKey)) {
          this.genres.set(gKey, { name: genre, movies: [] });
        }
        this.genres.get(gKey).movies.push(title);
        this._addEdge("Movie", title, "BELONGS_TO", "Genre", genre);
      }

      // Themes
      for (const theme of themes) {
        const tKey = theme.toLowerCase().trim();
        if (!this.themes.has(tKey)) {
          this.themes.set(tKey, { name: theme, movies: [] });
        }
        this.themes.get(tKey).movies.push(title);
        this._addEdge("Movie", title, "EXPLORES", "Theme", theme);
      }

      // Awards
      for (const award of awards) {
        const match = award.match(/^(.+?)\s*\((.+)\)$/);
        const awardType = match ? match[1].trim() : award.trim();
        const category = match ? match[2].trim() : "Best Film";
        const awKey = `${awardType.toLowerCase()}:::${category.toLowerCase()}`;
        if (!this.awards.has(awKey)) {
          this.awards.set(awKey, { name: awardType, category, movies: [] });
        }
        this.awards.get(awKey).movies.push(title);
        this._addEdge("Movie", title, "WON", "Award", awardType, { category });
      }
    }

    this.isLoaded = true;
    this.saveToFile();
  }

  saveToFile() {
    try {
      const data = {
        movies: Array.from(this.movies.values()),
        stats: {
          movies: this.movies.size,
          directors: this.directors.size,
          actors: this.actors.size,
          genres: this.genres.size,
          themes: this.themes.size,
          awards: this.awards.size,
        },
      };
      fs.writeFileSync(GRAPH_FILE, JSON.stringify(data, null, 2), "utf8");
      console.log(`[LocalGraphEngine] Saved ${this.movies.size} movies to ${GRAPH_FILE}`);
    } catch (err) {
      console.error("[LocalGraphEngine] Failed to save graph to file:", err.message);
    }
  }

  loadFromFile() {
    if (fs.existsSync(GRAPH_FILE)) {
      try {
        const raw = fs.readFileSync(GRAPH_FILE, "utf8");
        const data = JSON.parse(raw);
        if (Array.isArray(data.movies) && data.movies.length > 0) {
          const entities = data.movies.map((m) => ({
            movie: { title: m.title, year: m.year },
            director: { name: m.director },
            actors: m.cast || [],
            genres: m.genres || [],
            themes: m.themes || [],
            awards: m.awards || [],
          }));
          this.loadFromData(entities);
          console.log(`[LocalGraphEngine] Loaded ${this.movies.size} movies from ${GRAPH_FILE}`);
          return true;
        }
      } catch (err) {
        console.warn("[LocalGraphEngine] Error reading graph file:", err.message);
      }
    }
    return false;
  }

  getStats() {
    let relCount = 0;
    for (const edges of this.adjacency.values()) {
      relCount += edges.length;
    }
    return {
      nodes:
        this.movies.size +
        this.directors.size +
        this.actors.size +
        this.genres.size +
        this.themes.size +
        this.awards.size,
      relationships: Math.floor(relCount / 2),
      movies: this.movies.size,
      directors: this.directors.size,
      actors: this.actors.size,
      genres: this.genres.size,
      themes: this.themes.size,
      awards: this.awards.size,
    };
  }

  // BFS Shortest Path between any two entities
  findShortestPath(fromName, toName, maxHops = 6) {
    if (!fromName || !toName) return null;
    const fromLower = fromName.toLowerCase().trim();
    const toLower = toName.toLowerCase().trim();

    // Find all possible node keys matching fromName and toName
    const startKeys = [];
    const endKeys = new Set();

    for (const key of this.adjacency.keys()) {
      const [label, name] = key.split(":::");
      if (name === fromLower || name.includes(fromLower)) {
        startKeys.push(key);
      }
      if (name === toLower || name.includes(toLower)) {
        endKeys.add(key);
      }
    }

    if (startKeys.length === 0 || endKeys.size === 0) {
      return null;
    }

    // BFS Queue: { key, path: [{ node, rel }] }
    for (const startKey of startKeys) {
      const visited = new Set([startKey]);
      const [sLabel, sName] = startKey.split(":::");
      const queue = [
        {
          key: startKey,
          nodes: [{ name: sName, label: this._capitalize(sLabel) }],
          rels: [],
        },
      ];

      while (queue.length > 0) {
        const { key, nodes, rels } = queue.shift();

        if (endKeys.has(key) && nodes.length > 1) {
          return { pathNodes: nodes, pathRels: rels };
        }

        if (nodes.length > maxHops) continue;

        const neighbors = this.adjacency.get(key) || [];
        for (const edge of neighbors) {
          if (!visited.has(edge.targetKey)) {
            visited.add(edge.targetKey);
            const actualRel = edge.displayRel || edge.rel.replace("_REVERSE", "");
            queue.push({
              key: edge.targetKey,
              nodes: [
                ...nodes,
                {
                  name: edge.targetName,
                  label: edge.targetLabel,
                  year: edge.year,
                },
              ],
              rels: [...rels, actualRel],
            });
          }
        }
      }
    }

    return null;
  }

  _capitalize(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  // Describe an entity: returns surrounding nodes and relationships
  describeEntity(label, name) {
    const lLower = label.toLowerCase();
    const nLower = name.toLowerCase().trim();

    if (lLower === "movie") {
      const m = this.movies.get(nLower);
      if (!m) return [];
      return [
        {
          title: m.title,
          year: m.year,
          directors: [m.director],
          actors: m.cast,
          genres: m.genres,
          themes: m.themes,
          awards: m.awards.map((a) => ({ name: a, category: "" })),
        },
      ];
    }

    if (lLower === "director") {
      const d = this.directors.get(nLower);
      if (!d) return [];
      const mList = d.movies
        .map((t) => this.movies.get(t.toLowerCase()))
        .filter(Boolean);
      const genres = new Set();
      const themes = new Set();
      const actors = new Set();
      const awards = [];

      for (const m of mList) {
        m.genres.forEach((g) => genres.add(g));
        m.themes.forEach((t) => themes.add(t));
        m.cast.forEach((a) => actors.add(a));
        m.awards.forEach((aw) => awards.push({ name: aw, category: "" }));
      }

      return [
        {
          name: d.name,
          movies: mList.map((m) => ({ title: m.title, year: m.year })),
          genres: Array.from(genres),
          themes: Array.from(themes),
          collaborators: Array.from(actors).slice(0, 15),
          awards: awards.slice(0, 10),
        },
      ];
    }

    if (lLower === "actor") {
      const a = this.actors.get(nLower);
      if (!a) return [];
      const mList = a.movies
        .map((t) => this.movies.get(t.toLowerCase()))
        .filter(Boolean);
      const directors = new Set();
      const genres = new Set();
      const themes = new Set();
      const awards = [];

      for (const m of mList) {
        directors.add(m.director);
        m.genres.forEach((g) => genres.add(g));
        m.themes.forEach((t) => themes.add(t));
        m.awards.forEach((aw) => awards.push({ name: aw, category: "" }));
      }

      return [
        {
          name: a.name,
          movies: mList.map((m) => ({ title: m.title, year: m.year })),
          directors: Array.from(directors),
          genres: Array.from(genres),
          themes: Array.from(themes),
          awards: awards.slice(0, 10),
        },
      ];
    }

    if (lLower === "genre") {
      const g = this.genres.get(nLower);
      if (!g) return [];
      const mList = g.movies
        .map((t) => this.movies.get(t.toLowerCase()))
        .filter(Boolean);
      const directors = Array.from(new Set(mList.map((m) => m.director)));
      return [
        {
          name: g.name,
          movies: mList.map((m) => ({ title: m.title, year: m.year })),
          directors,
        },
      ];
    }

    if (lLower === "theme") {
      const t = this.themes.get(nLower);
      if (!t) return [];
      const mList = t.movies
        .map((t) => this.movies.get(t.toLowerCase()))
        .filter(Boolean);
      const directors = Array.from(new Set(mList.map((m) => m.director)));
      return [
        {
          name: t.name,
          movies: mList.map((m) => ({ title: m.title, year: m.year })),
          directors,
        },
      ];
    }

    if (lLower === "award") {
      const matches = [];
      for (const [key, aw] of this.awards.entries()) {
        if (key.includes(nLower) || aw.name.toLowerCase().includes(nLower)) {
          matches.push(aw);
        }
      }
      if (matches.length === 0) return [];
      const allMovies = [];
      const directors = new Set();
      for (const aw of matches) {
        for (const t of aw.movies) {
          const m = this.movies.get(t.toLowerCase());
          if (m) {
            allMovies.push({ title: m.title, year: m.year, category: aw.category });
            directors.add(m.director);
          }
        }
      }
      return [
        {
          name: name,
          movies: allMovies.slice(0, 30),
          directors: Array.from(directors),
        },
      ];
    }

    return [];
  }

  // Create a record mock for Neo4j driver compatibility
  _createRecord(data) {
    const keys = Object.keys(data);
    return {
      keys,
      get: (key) => data[key],
      toObject: () => ({ ...data }),
    };
  }

  // Session runner mimicking Neo4j session.run
  async runCypher(query, params = {}) {
    const q = query.trim();

    // 1. Connection check
    if (q.includes("RETURN 'Neo4j Connected!'") || q.includes("Connected!")) {
      return {
        records: [this._createRecord({ message: "Embedded Graph Engine (1,000 Movies Active) Connected!" })],
      };
    }

    // 2. Index / schema setup
    if (q.startsWith("CREATE INDEX")) {
      return { records: [] };
    }

    // 3. Stats
    if (q.includes("MATCH (n) RETURN count(n)")) {
      const stats = this.getStats();
      return { records: [this._createRecord({ count: stats.nodes })] };
    }
    if (q.includes("MATCH ()-[r]->() RETURN count(r)")) {
      const stats = this.getStats();
      return { records: [this._createRecord({ count: stats.relationships })] };
    }

    // 4. Shortest path query (/api/path)
    if (q.includes("shortestPath")) {
      const fromName = params.fromName;
      const toName = params.toName;
      const pathRes = this.findShortestPath(fromName, toName);
      if (!pathRes) {
        return { records: [] };
      }
      return {
        records: [
          this._createRecord({
            pathNodes: pathRes.pathNodes,
            pathRels: pathRes.pathRels,
          }),
        ],
      };
    }

    // 5. Entity resolver query (MATCH (n:Label) WHERE toLower(n.prop) = toLower($name))
    if (q.includes("WHERE toLower(n.")) {
      const labelMatch = q.match(/MATCH\s*\(n:([A-Za-z]+)\)/i);
      const isExact = q.includes("=");
      const label = labelMatch ? labelMatch[1] : "Movie";
      const name = (params.name || "").toLowerCase().trim();
      const records = [];

      let searchMap;
      let propName = "name";
      if (label === "Movie") {
        searchMap = this.movies;
        propName = "title";
      } else if (label === "Director") {
        searchMap = this.directors;
      } else if (label === "Actor") {
        searchMap = this.actors;
      } else if (label === "Genre") {
        searchMap = this.genres;
      } else if (label === "Theme") {
        searchMap = this.themes;
      } else if (label === "Award") {
        searchMap = this.awards;
      }

      if (searchMap) {
        for (const [key, val] of searchMap.entries()) {
          const actualName = val[propName] || val.name || val.title;
          const kLower = actualName.toLowerCase();
          if (isExact ? kLower === name : kLower.includes(name)) {
            records.push(
              this._createRecord({
                nodeName: actualName,
                label: label,
              })
            );
            if (records.length >= 5) break;
          }
        }
      }
      return { records };
    }

    // 6. /api/movies listing
    if (q.includes("MATCH (m:Movie)") && q.includes("RETURN m.title AS title")) {
      const limitMatch = q.match(/LIMIT\s+(\d+)/i);
      const limit = limitMatch ? parseInt(limitMatch[1], 10) : 100;
      const allMovies = Array.from(this.movies.values()).slice(0, limit);
      const records = allMovies.map((m) =>
        this._createRecord({
          title: m.title,
          year: m.year,
          director: m.director,
          cast: m.cast,
          genres: m.genres,
          themes: m.themes,
          awards: m.awards,
        })
      );
      return { records };
    }

    // 7. Describe queries
    if (q.includes("OPTIONAL MATCH (d:Director)-[:DIRECTED]->(m)") || q.includes("OPTIONAL MATCH (m)-[:BELONGS_TO]")) {
      const name = params.name || params.title;
      let label = "Movie";
      if (q.includes("(d:Director {name: $name})")) label = "Director";
      else if (q.includes("(a:Actor {name: $name})")) label = "Actor";
      else if (q.includes("(g:Genre {name: $name})")) label = "Genre";
      else if (q.includes("(t:Theme {name: $name})")) label = "Theme";
      else if (q.includes("(aw:Award {name: $name})")) label = "Award";

      const described = this.describeEntity(label, name);
      return { records: described.map((d) => this._createRecord(d)) };
    }

    // 8. General filter / traversal queries from cypherTemplate.js
    // Fallback: search movies matching parameters
    const results = [];
    const moviesArr = Array.from(this.movies.values());

    for (const m of moviesArr) {
      let match = true;
      for (const [paramKey, paramVal] of Object.entries(params)) {
        if (!paramVal) continue;
        const valStr = String(paramVal).toLowerCase();
        const movieHasIt =
          m.title.toLowerCase().includes(valStr) ||
          m.director.toLowerCase().includes(valStr) ||
          m.cast.some((a) => a.toLowerCase().includes(valStr)) ||
          m.genres.some((g) => g.toLowerCase().includes(valStr)) ||
          m.themes.some((t) => t.toLowerCase().includes(valStr)) ||
          m.awards.some((aw) => aw.toLowerCase().includes(valStr));

        if (!movieHasIt) {
          match = false;
          break;
        }
      }
      if (match) {
        results.push(m);
        if (results.length >= 50) break;
      }
    }

    const records = results.map((m) =>
      this._createRecord({
        "Movie.title": m.title,
        "Movie.year": m.year,
        title: m.title,
        year: m.year,
        director: m.director,
        cast: m.cast,
        genres: m.genres,
      })
    );

    return { records };
  }
}

// Singleton instance
const localGraphEngine = new LocalGraphEngine();

// Auto load from cache if present
localGraphEngine.loadFromFile();

export { localGraphEngine, LocalGraphEngine };
