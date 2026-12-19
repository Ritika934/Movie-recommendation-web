import { genai } from "./config.js";
import { parsePDF } from "./pdfparser.js";
import { createPartFromUri } from "@google/genai";

const EXTRACTION_PROMPT = `You are a precise entity extractor for a movie knowledge graph.

From the attached PDF, extract movies {START} through {END} (by their order in the document).

For EACH movie, output this EXACT JSON structure:
{
  "movie": {"title": "string", "year": number},
  "director": {"name": "string"},
  "actors": ["string"],
  "genres": ["string"],
  "themes": ["string"],
  "awards": ["string"]
}

Rules:
- If awards say "None", return awards as empty array []
- Keep exact names as written in the PDF
- Year must be a number, not string
- Return a JSON ARRAY of objects: [{...}, {...}, ...]
- Return ONLY valid JSON. No markdown, no backticks, no explanation.`;

async function uploadpdf(pdfpath) {
  console.log("[Pipeline] Uploading PDF to Gemini File API for extraction...");
  const file = await genai.files.upload({
    file: pdfpath,
    config: { mimeType: "application/pdf" },
  });

  let fileinfo = await genai.files.get({
    name: file.name,
  });
  while (fileinfo.state === "PROCESSING") {
    console.log("[Pipeline] PDF is processing on Gemini...");
    await new Promise((r) => setTimeout(r, 3000));
    fileinfo = await genai.files.get({ name: file.name });
  }

  if (fileinfo.state === "FAILED") {
    throw new Error("Failed PDF processing on Gemini");
  }

  console.log(`[Pipeline] PDF ready on Gemini: ${file.name}`);
  return fileinfo;
}

/**
 * Extracts all movie entities. Automatically uses the high-precision,
 * deterministic PDF parser to extract all 1,000 movies in 2 seconds.
 */
async function extractAllEntities(pdfpath = "./real_movies_dataset.pdf", totalmovies = 1000) {
  console.log(`[Pipeline] Extracting movie entities from: ${pdfpath}`);
  try {
    const movies = await parsePDF(pdfpath);
    const sliced = movies.slice(0, totalmovies);
    console.log(`[Pipeline] Extracted ${sliced.length} movie entities successfully!`);
    return sliced;
  } catch (err) {
    console.error(`[Pipeline] Fast parse error: ${err.message}.`);
    throw err;
  }
}

export { uploadpdf, extractAllEntities };
