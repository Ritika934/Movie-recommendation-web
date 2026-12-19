const posterCache = new Map();
const detailCache = new Map();
const personPhotoCache = new Map();

const OMDB_KEY = import.meta.env.VITE_OMDB_API_KEY || "trilogy";

async function queryOmdb(paramsObj) {
  const params = new URLSearchParams({ ...paramsObj, apikey: OMDB_KEY });
  const res = await fetch(`https://www.omdbapi.com/?${params.toString()}`);
  if (!res.ok) return null;
  const data = await res.json();
  return data?.Response === "True" ? data : null;
}

/**
 * Dynamically resolves a movie poster URL by title and year via OMDb API.
 * Retries without year if title+year yields no hit.
 */
export async function fetchMoviePoster(title, year) {
  if (!title) return null;
  const key = `${title}-${year || ""}`.toLowerCase();
  if (posterCache.has(key)) {
    return posterCache.get(key);
  }

  try {
    let data = await queryOmdb({
      t: title,
      ...(year ? { y: String(year) } : {}),
    });

    if (!data && year) {
      data = await queryOmdb({ t: title });
    }

    if (data?.Poster && data.Poster !== "N/A") {
      posterCache.set(key, data.Poster);
      detailCache.set(key, data);
      return data.Poster;
    }
  } catch {
    // Fallback handled gracefully by caller
  }

  posterCache.set(key, null);
  return null;
}

/**
 * Fetches rich details (poster, runtime, language, full plot, rated, country)
 * for the Movie Details Page while preserving dataset attributes.
 */
export async function fetchMovieEnrichment(title, year) {
  if (!title) return null;
  const key = `${title}-${year || ""}`.toLowerCase();
  if (detailCache.has(key)) {
    return detailCache.get(key);
  }

  try {
    let data = await queryOmdb({
      t: title,
      ...(year ? { y: String(year) } : {}),
      plot: "full",
    });

    if (!data && year) {
      data = await queryOmdb({ t: title, plot: "full" });
    }

    if (data) {
      detailCache.set(key, data);
      if (data.Poster && data.Poster !== "N/A") {
        posterCache.set(key, data.Poster);
      }
      return data;
    }
  } catch {
    // Ignore enrichment error; dataset fields still render
  }

  return null;
}

/**
 * Fetches an actor or director portrait URL dynamically from Wikipedia REST API.
 */
export async function fetchPersonPhoto(name) {
  if (!name || name === "Unknown") return null;
  const key = name.toLowerCase().trim();
  if (personPhotoCache.has(key)) {
    return personPhotoCache.get(key);
  }

  try {
    const slug = encodeURIComponent(name.trim().replace(/\s+/g, "_"));
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`
    );
    if (res.ok) {
      const data = await res.json();
      if (data?.thumbnail?.source) {
        personPhotoCache.set(key, data.thumbnail.source);
        return data.thumbnail.source;
      }
    }
  } catch {
    // Fall back to initials avatar in UI
  }

  personPhotoCache.set(key, null);
  return null;
}
