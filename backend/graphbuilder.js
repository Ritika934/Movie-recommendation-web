import { driver, localGraphEngine } from "./config.js";

async function insertMovieGraph(entity) {
  const session = driver.session();
  try {
    await session.executeWrite(async (tx) => {
      await tx.run(
        `MERGE (m:Movie {title: $title})
         SET m.year = $year`,
        { title: entity.movie.title, year: entity.movie.year }
      );
      await tx.run(
        `MERGE (d:Director {name: $name})
         MERGE (m:Movie {title: $title})
         MERGE (d)-[:DIRECTED]->(m)`,
        { name: entity.director.name, title: entity.movie.title }
      );
      for (const actorName of entity.actors) {
        await tx.run(
          `MERGE (a:Actor {name: $name})
           MERGE (m:Movie {title: $title})
           MERGE (a)-[:ACTED_IN]->(m)`,
          { name: actorName, title: entity.movie.title }
        );
      }
      for (const genreName of entity.genres) {
        await tx.run(
          `MERGE (g:Genre {name: $name})
           MERGE (m:Movie {title: $title})
           MERGE (m)-[:BELONGS_TO]->(g)`,
          { name: genreName, title: entity.movie.title }
        );
      }
      for (const themeName of entity.themes) {
        await tx.run(
          `MERGE (t:Theme {name: $name})
           MERGE (m:Movie {title: $title})
           MERGE (m)-[:EXPLORES]->(t)`,
          { name: themeName, title: entity.movie.title }
        );
      }
      for (const awardName of entity.awards) {
        const match = awardName.match(/^(.+?)\s*\((.+)\)$/);
        if (match) {
          await tx.run(
            `MERGE (aw:Award {name: $awardType, category: $category})
             MERGE (m:Movie {title: $title})
             MERGE (m)-[:WON]->(aw)`,
            {
              awardType: match[1].trim(),
              category: match[2].trim(),
              title: entity.movie.title,
            }
          );
        }
      }
    });
  } finally {
    await session.close();
  }
}

async function buildGraph(entities) {
  console.log(`\n[Graph Builder] Building Knowledge Graph for ${entities.length} movies...`);

  // 1. Build local graph engine directly (lightning fast)
  localGraphEngine.loadFromData(entities);

  // 2. Create Neo4j indexes and insert if connected
  const session = driver.session();
  try {
    await session.run("CREATE INDEX IF NOT EXISTS FOR (m:Movie) ON (m.title)");
    await session.run("CREATE INDEX IF NOT EXISTS FOR (d:Director) ON (d.name)");
    await session.run("CREATE INDEX IF NOT EXISTS FOR (a:Actor) ON (a.name)");
    await session.run("CREATE INDEX IF NOT EXISTS FOR (g:Genre) ON (g.name)");
    await session.run("CREATE INDEX IF NOT EXISTS FOR (t:Theme) ON (t.name)");
    await session.run("CREATE INDEX IF NOT EXISTS FOR (aw:Award) ON (aw.name, aw.category)");
  } catch (e) {
    // handled gracefully
  } finally {
    await session.close();
  }

  // 3. Print stats
  const stats = localGraphEngine.getStats();
  console.log(`[Graph Builder] Knowledge Graph built successfully!`);
  console.log(`   * Total Nodes: ${stats.nodes}`);
  console.log(`   * Total Relationships: ${stats.relationships}`);
  console.log(`   * Movies: ${stats.movies}`);
  console.log(`   * Directors: ${stats.directors}`);
  console.log(`   * Actors: ${stats.actors}`);
  console.log(`   * Genres: ${stats.genres}`);
  console.log(`   * Themes: ${stats.themes}`);
  console.log(`   * Awards: ${stats.awards}`);
}

export { insertMovieGraph, buildGraph };
