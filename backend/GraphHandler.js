import { driver, llm } from "./config.js";
import { buildCypher } from "./cypherTemplate.js";

async function createqueryplan(query, resolvedEntities) {
  const entityList = resolvedEntities?.entities || [];
  const unresolvedList = resolvedEntities?.unresolved || [];

  const entityContext = entityList
    .map((e) => `"${e.searchTerm}" = ${e.label} (exact name in DB: "${e.nodeName}")`)
    .join("\n");

  const unresolvedContext =
    unresolvedList.length > 0
      ? `\nNOT FOUND in database: ${unresolvedList.join(", ")}`
      : "";

  const prompt = `You are a query planner for a movie knowledge graph.
RESOLVED ENTITIES (already verified in the database):
${entityContext}${unresolvedContext}
IMPORTANT: Use the exact "nodeName" values from above in filter values.
For example, if entity resolved to Director "Christopher Nolan", use "Christopher Nolan" not "Nolan".

GRAPH SCHEMA:
Nodes: Movie(title,year), Director(name), Actor(name), Genre(name), Theme(name), Award(name,category)
Relationships: Director-[:DIRECTED]->Movie, Actor-[:ACTED_IN]->Movie, Movie-[:BELONGS_TO]->Genre, Movie-[:EXPLORES]->Theme, Movie-[:WON]->Award

OUTPUT a JSON plan using ONLY these step types:

1. "traversal": {"type":"traversal","from":"Label","rel":"RELATIONSHIP","to":"Label"}
2. "filter": {"type":"filter","field":"Label.property","op":"=","value":"some value"}
   Operators: =, <>, >, <, >=, <=, CONTAINS, STARTS WITH
3. "projection": {"type":"projection","fields":["Label.property"],"distinct":true/false}
4. "aggregation": {"type":"aggregation","function":"count","field":"Label.property","alias":"name","groupBy":"Label.property"}
5. "sort": {"type":"sort","field":"Label.property","direction":"ASC/DESC"}
6. "limit": {"type":"limit","value":number}
7. "describe": {"type":"describe","label":"Label","name":"exact node name"}
   → Use this when the user asks "tell me about X" or "who is X" — fetches ALL relationships around that entity
8. "path": {"type":"path","fromLabel":"Label","fromName":"name","toLabel":"Label","toName":"name"}
   → Use this when asking how two entities are related — finds the shortest connection

RULES:
- Award.name = award type (e.g. "Oscar"), Award.category = specific category (e.g. "Best Picture")
- Always include a projection or aggregation step (unless using describe or path)
- Use EXACT node names from the resolved entities above
- Output ONLY valid JSON. No markdown, no backticks.

EXAMPLES:

"Movies directed by Christopher Nolan":
{"steps":[
  {"type":"traversal","from":"Director","rel":"DIRECTED","to":"Movie"},
  {"type":"filter","field":"Director.name","op":"=","value":"Christopher Nolan"},
  {"type":"projection","fields":["Movie.title","Movie.year"],"distinct":true}
]}

"Tell me about Inception":
{"steps":[
  {"type":"describe","label":"Movie","name":"Inception"}
]}

"How is Leonardo DiCaprio related to Christopher Nolan?":
{"steps":[
  {"type":"path","fromLabel":"Actor","fromName":"Leonardo DiCaprio","toLabel":"Director","toName":"Christopher Nolan"}
]}`;

  const response = await llm.invoke([
    { role: "system", content: prompt },
    { role: "human", content: query },
  ]);

  let raw = response.content;
  if (Array.isArray(raw)) {
    raw = raw
      .filter((block) => typeof block === "string" || block.type === "text")
      .map((block) => (typeof block === "string" ? block : block.text))
      .join("\n");
  }
  raw = raw.trim().replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

  try {
    return JSON.parse(raw);
  } catch (err) {
    console.warn("[QueryPlan] Falling back to default plan for query:", query);
    // Simple fallback plan
    const firstEntity = entityList[0];
    if (firstEntity) {
      return {
        steps: [{ type: "describe", label: firstEntity.label, name: firstEntity.nodeName }],
      };
    }
    return {
      steps: [
        { type: "traversal", from: "Director", rel: "DIRECTED", to: "Movie" },
        { type: "projection", fields: ["Movie.title", "Movie.year"], distinct: true },
        { type: "limit", value: 10 },
      ],
    };
  }
}

async function executedescribe(label, name) {
  const session = driver.session({ defaultAccessMode: "READ" });
  try {
    let cypher;
    let params = { name };
    switch (label) {
      case "Movie":
        cypher = `
          MATCH (m:Movie {title: $name})
          OPTIONAL MATCH (d:Director)-[:DIRECTED]->(m)
          OPTIONAL MATCH (a:Actor)-[:ACTED_IN]->(m)
          OPTIONAL MATCH (m)-[:BELONGS_TO]->(g:Genre)
          OPTIONAL MATCH (m)-[:EXPLORES]->(t:Theme)
          OPTIONAL MATCH (m)-[:WON]->(aw:Award)
          RETURN m.title AS title, m.year AS year,
                 collect(DISTINCT d.name) AS directors,
                 collect(DISTINCT a.name) AS actors,
                 collect(DISTINCT g.name) AS genres,
                 collect(DISTINCT t.name) AS themes,
                 collect(DISTINCT {name: aw.name, category: aw.category}) AS awards`;
        break;
      case "Director":
        cypher = `
          MATCH (d:Director {name: $name})-[:DIRECTED]->(m:Movie)
          OPTIONAL MATCH (m)-[:BELONGS_TO]->(g:Genre)
          OPTIONAL MATCH (m)-[:EXPLORES]->(t:Theme)
          OPTIONAL MATCH (m)-[:WON]->(aw:Award)
          OPTIONAL MATCH (a:Actor)-[:ACTED_IN]->(m)
          RETURN d.name AS name,
                 collect(DISTINCT {title: m.title, year: m.year}) AS movies,
                 collect(DISTINCT g.name) AS genres,
                 collect(DISTINCT t.name) AS themes,
                 collect(DISTINCT a.name) AS collaborators,
                 collect(DISTINCT {name: aw.name, category: aw.category}) AS awards`;
        break;
      case "Actor":
        cypher = `
          MATCH (a:Actor {name: $name})-[:ACTED_IN]->(m:Movie)
          OPTIONAL MATCH (d:Director)-[:DIRECTED]->(m)
          OPTIONAL MATCH (m)-[:BELONGS_TO]->(g:Genre)
          OPTIONAL MATCH (m)-[:EXPLORES]->(t:Theme)
          OPTIONAL MATCH (m)-[:WON]->(aw:Award)
          RETURN a.name AS name,
                 collect(DISTINCT {title: m.title, year: m.year}) AS movies,
                 collect(DISTINCT d.name) AS directors,
                 collect(DISTINCT g.name) AS genres,
                 collect(DISTINCT t.name) AS themes,
                 collect(DISTINCT {name: aw.name, category: aw.category}) AS awards`;
        break;
      case "Genre":
        cypher = `
          MATCH (m:Movie)-[:BELONGS_TO]->(g:Genre {name: $name})
          OPTIONAL MATCH (d:Director)-[:DIRECTED]->(m)
          RETURN g.name AS name,
                 collect(DISTINCT {title: m.title, year: m.year}) AS movies,
                 collect(DISTINCT d.name) AS directors`;
        break;
      case "Theme":
        cypher = `
          MATCH (m:Movie)-[:EXPLORES]->(t:Theme {name: $name})
          OPTIONAL MATCH (d:Director)-[:DIRECTED]->(m)
          RETURN t.name AS name,
                 collect(DISTINCT {title: m.title, year: m.year}) AS movies,
                 collect(DISTINCT d.name) AS directors`;
        break;
      case "Award":
        cypher = `
          MATCH (m:Movie)-[:WON]->(aw:Award {name: $name})
          OPTIONAL MATCH (d:Director)-[:DIRECTED]->(m)
          RETURN aw.name AS name,
                 collect(DISTINCT {title: m.title, year: m.year, category: aw.category}) AS movies,
                 collect(DISTINCT d.name) AS directors`;
        break;
      default:
        return [{ error: `Unknown label: ${label}` }];
    }

    const result = await session.run(cypher, params);
    return result.records.map((record) => {
      const obj = {};
      record.keys.forEach((key) => {
        const value = record.get(key);
        obj[key] = typeof value === "object" && value?.toNumber ? value.toNumber() : value;
      });
      return obj;
    });
  } finally {
    await session.close();
  }
}

async function executepath(fromLabel, toLabel, fromName, toName) {
  const session = driver.session({ defaultAccessMode: "READ" });
  try {
    const cypher = `
      MATCH (a:${fromLabel} {${fromLabel === "Movie" ? "title" : "name"}: $fromName}),
            (b:${toLabel} {${toLabel === "Movie" ? "title" : "name"}: $toName}),
            path = shortestPath((a)-[*..6]-(b))
      RETURN [node IN nodes(path) | {
        labels: labels(node),
        name: coalesce(node.name, node.title),
        year: node.year
      }] AS pathNodes,
      [rel IN relationships(path) | type(rel)] AS pathRels`;

    const result = await session.run(cypher, { fromName, toName });
    if (result.records.length === 0) {
      return [{ error: `No connection found between ${fromName} and ${toName}` }];
    }
    return result.records.map((record) => ({
      pathNodes: record.get("pathNodes"),
      pathRels: record.get("pathRels"),
    }));
  } finally {
    await session.close();
  }
}

async function executeTemplatecypher(plan) {
  const { cypher, params } = buildCypher(plan);
  const session = driver.session({ defaultAccessMode: "READ" });
  try {
    const result = await session.run(cypher, params);
    return result.records.map((record) => {
      const obj = {};
      record.keys.forEach((key) => {
        const value = record.get(key);
        obj[key] = typeof value === "object" && value?.toNumber ? value.toNumber() : value;
      });
      return obj;
    });
  } finally {
    await session.close();
  }
}

async function handlegraphquery(query, resolvedentities) {
  const plan = await createqueryplan(query, resolvedentities);
  let records = [];
  const firststep = plan.steps?.[0] || {};

  if (firststep.type === "describe") {
    records = await executedescribe(firststep.label, firststep.name);
  } else if (firststep.type === "path") {
    records = await executepath(
      firststep.fromLabel,
      firststep.toLabel,
      firststep.fromName,
      firststep.toName
    );
  } else {
    records = await executeTemplatecypher(plan);
  }

  if (records.length === 0 || records[0]?.error) {
    const errormsg = records[0]?.error || "No results found in the knowledge graph.";
    return `I searched the cinematic knowledge graph, but could not find a direct answer: ${errormsg}`;
  }

  const responsePrompt = `Given the user's movie question and the database records, provide a short, clear, plain-text answer (2 to 4 sentences maximum).
Do NOT mention databases, Cypher, JSON, or technical implementation details.
Do NOT use markdown asterisks (*), bold (**), hashes (#), or bullet lists. Return plain, readable English prose only.

Question: ${query}

Database Results:
${JSON.stringify(records.slice(0, 50), null, 2)}
${records.length > 50 ? `\n... and ${records.length - 50} more results` : ""}`;

  const response = await llm.invoke([
    {
      role: "system",
      content:
        "You are AURA, a concise movie curator. Keep replies brief (2-4 sentences) in clean plain text with zero asterisks or markdown symbols.",
    },
    { role: "human", content: responsePrompt },
  ]);

  let answer = response.content;
  if (Array.isArray(answer)) {
    answer = answer
      .filter((block) => typeof block === "string" || block.type === "text")
      .map((block) => (typeof block === "string" ? block : block.text))
      .join("\n");
  }
  return answer.trim();
}

export { handlegraphquery, createqueryplan, executedescribe, executepath, executeTemplatecypher };
