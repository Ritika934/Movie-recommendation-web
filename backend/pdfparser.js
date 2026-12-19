import fs from "fs";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { PDFParse } = require("pdf-parse");

/**
 * Robustly parses real_movies_dataset.pdf and extracts all structured movie records.
 * @param {string} pdfPath
 * @returns {Promise<Array<{movie: {title: string, year: number}, director: {name: string}, actors: string[], genres: string[], themes: string[], awards: string[]}>>}
 */
async function parsePDF(pdfPath = "./real_movies_dataset.pdf") {
  console.log(`[Parser] Reading PDF dataset from: ${pdfPath}`);
  const dataBuffer = fs.readFileSync(pdfPath);
  const parser = new PDFParse(new Uint8Array(dataBuffer));
  const rawResult = await parser.getText();
  const text = typeof rawResult === "string" ? rawResult : rawResult.text;

  // Clean page markers like "-- 1 of 435 --"
  const cleaned = text.replace(/--\s*\d+\s+of\s+\d+\s*--/g, "");

  // Split by divider dashes
  const blocks = cleaned.split(/----------------------------------------+/);
  console.log(`[Parser] PDF text extracted. Processing ${blocks.length} raw blocks...`);

  const movies = [];

  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed.includes("Movie Title:")) continue;

    const titleMatch = trimmed.match(/Movie Title:\s*(.+)/);
    const yearMatch = trimmed.match(/Release Year:\s*(\d+)/);
    const directorMatch = trimmed.match(/Director:\s*(.+)/);

    function extractList(sectionName) {
      const regex = new RegExp(
        `${sectionName}:\\s*([\\s\\S]*?)(?=(Release Year:|Director:|Actors:|Genre:|Themes:|Awards:|$))`,
        "i"
      );
      const match = trimmed.match(regex);
      if (!match) return [];
      return match[1]
        .split("\n")
        .map((l) => l.replace(/^-\s*/, "").trim())
        .filter((l) => l && l.toLowerCase() !== "none");
    }

    const title = titleMatch ? titleMatch[1].trim() : null;
    const year = yearMatch ? parseInt(yearMatch[1].trim(), 10) : 2020;
    const director = directorMatch ? directorMatch[1].trim() : "Unknown";
    const actors = extractList("Actors");
    const genres = extractList("Genre");
    const themes = extractList("Themes");
    const awards = extractList("Awards");

    if (title) {
      movies.push({
        movie: { title, year },
        director: { name: director },
        actors,
        genres,
        themes,
        awards,
      });
    }
  }

  console.log(`[Parser] Successfully extracted ${movies.length} structured movie records!`);
  return movies;
}

export { parsePDF };
