import { useEffect, useRef, useState } from "react";
import {
  fetchMovieEnrichment,
  fetchMoviePoster,
  fetchPersonPhoto,
} from "../utils/poster";
import { getTranslations } from "../utils/i18n";
import Navbar from "./Navbar";
import MovieCard from "./MovieCard";
import { apiUrl } from "../utils/api";

/**
 * Extracts a clean, short, complete-sentence summary (never cut mid-sentence).
 */
function buildCompleteShortSummary(plotText, movie) {
  if (plotText && plotText !== "N/A") {
    const sentences = plotText
      .trim()
      .split(/(?<=[.!?])\s+/)
      .filter(Boolean);
    if (sentences.length > 0) {
      const firstTwo = sentences.slice(0, 2).join(" ");
      if (firstTwo.length <= 240) return firstTwo;
      return sentences[0];
    }
  }
  const themesText =
    movie.themes?.slice(0, 3).join(", ") || "character and storytelling";
  return `${movie.title} (${movie.year}) is a ${
    movie.genres?.join(" / ") || "feature"
  } film directed by ${movie.director}, centering on ${themesText}.`;
}

/**
 * Builds a rich, detailed storyline combining the complete plot with rich
 * context around themes, direction, performances, and accolades.
 */
function buildExpandedStoryline(enrichment, movie) {
  const basePlot =
    enrichment?.Plot && enrichment.Plot !== "N/A"
      ? enrichment.Plot.trim()
      : movie.plot;

  const genresList =
    movie.genres?.length > 0 ? movie.genres.join(", ") : "cinema";
  const themesList =
    movie.themes?.length > 0
      ? movie.themes.join(", ")
      : "identity, conflict, and human resilience";
  const actorsList =
    movie.cast?.length > 0
      ? movie.cast.join(", ")
      : "its featured actors";
  const awardsLine =
    movie.awards?.length > 0
      ? `The film has been honored with ${movie.awards.join(", ")}.`
      : "";
  const productionLine = [
    enrichment?.Country && enrichment.Country !== "N/A"
      ? `Produced in ${enrichment.Country}`
      : null,
    enrichment?.Language && enrichment.Language !== "N/A"
      ? `presented in ${enrichment.Language}`
      : null,
    enrichment?.Runtime && enrichment.Runtime !== "N/A"
      ? `with a runtime of ${enrichment.Runtime}`
      : null,
  ]
    .filter(Boolean)
    .join(", ");

  return [
    basePlot,
    `Directed by ${movie.director || "its filmmaker"} and released in ${
      movie.year
    }, the narrative unfolds across ${genresList} sensibilities while exploring deeper thematic currents of ${themesList}. Featuring performances from ${actorsList}, every key arc ties emotional stakes back to these central motifs. ${awardsLine} ${
      productionLine ? `${productionLine}.` : ""
    }`.trim(),
  ].join("\n\n");
}

function PersonCard({ name, role }) {
  const [photo, setPhoto] = useState(null);

  useEffect(() => {
    let active = true;
    fetchPersonPhoto(name).then((url) => {
      if (active && url) setPhoto(url);
    });
    return () => {
      active = false;
    };
  }, [name]);

  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="flex items-center gap-5 rounded-xl bg-[#0D0D0D] p-4 shadow-[0_14px_34px_rgba(0,0,0,0.95)] transition-all duration-300 hover:-translate-y-1.5 hover:bg-[#141414] hover:shadow-[0_22px_45px_rgba(0,0,0,0.98)]">
      {/* Large Face Portrait (Pure Blackish Tone, Zero White Border) */}
      <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full bg-[#060606] shadow-[0_12px_28px_rgba(0,0,0,0.95)] sm:h-28 sm:w-28">
        {photo ? (
          <img
            src={photo}
            alt={name}
            loading="lazy"
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#141414] font-display text-2xl font-bold text-white">
            {initials}
          </div>
        )}
      </div>

      <div className="min-w-0">
        <p className="font-display text-lg font-bold leading-snug text-white">
          {name}
        </p>
        <p className="font-inter mt-1 text-xs font-semibold uppercase tracking-wider text-[#E50914]">
          {role}
        </p>
      </div>
    </div>
  );
}

export default function MovieDetailsPage({
  movie,
  onGoHome,
  onSelectMovie,
  watchlist,
  onToggleWatchlist,
  onOpenWatchlist,
  language,
  onChangeLanguage,
}) {
  const [poster, setPoster] = useState(null);
  const [enrichment, setEnrichment] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [loadingRecs, setLoadingRecs] = useState(true);
  const recRowRef = useRef(null);

  const t = getTranslations(language);

  function scrollRecommendations(direction) {
    if (!recRowRef.current) return;
    recRowRef.current.scrollBy({
      left: direction * 340,
      behavior: "smooth",
    });
  }

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });

    let active = true;
    setPoster(null);
    setEnrichment(null);
    setRecommendations([]);
    setLoadingRecs(true);

    fetchMoviePoster(movie.title, movie.year).then((url) => {
      if (active && url) setPoster(url);
    });

    fetchMovieEnrichment(movie.title, movie.year).then((data) => {
      if (active && data) setEnrichment(data);
    });

    fetch(apiUrl(`/api/recommendations/${encodeURIComponent(movie.title)}`))
      .then((res) => res.json())
      .then((data) => {
        if (active) {
          setRecommendations((data?.recommendations || []).slice(0, 8));
          setLoadingRecs(false);
        }
      })
      .catch((err) => {
        console.error("Failed to fetch recommendations:", err);
        if (active) setLoadingRecs(false);
      });

    return () => {
      active = false;
    };
  }, [movie.title, movie.year]);

  const primeVideoUrl = `https://www.primevideo.com/search?phrase=${encodeURIComponent(
    movie.title
  )}`;

  const watchlistTitles = new Set(watchlist.map((m) => m.title.toLowerCase()));
  const inWatchlist = watchlistTitles.has(movie.title.toLowerCase());

  const shortValidSummary = buildCompleteShortSummary(
    enrichment?.Plot,
    movie
  );
  const expandedStoryline = buildExpandedStoryline(enrichment, movie);

  return (
    <div className="min-h-screen bg-[#050505] text-white">
      <Navbar
        onGoHome={onGoHome}
        watchlistCount={watchlist.length}
        onOpenWatchlist={onOpenWatchlist}
        language={language}
        onChangeLanguage={onChangeLanguage}
      />

      <main className="mx-auto w-full max-w-[1680px] space-y-12 px-6 py-8 sm:px-10 lg:px-14">
        {/* 1. COMPACT UPPER HERO SECTION (Pure Blackish Tone) */}
        <section className="flex flex-col gap-8 rounded-2xl bg-[#0A0A0A] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.95)] sm:p-8 md:flex-row md:items-center">
          <div className="mx-auto w-56 shrink-0 md:mx-0 md:w-64">
            <div className="aspect-[2/3] w-full overflow-hidden rounded-xl bg-[#050505] shadow-[0_20px_50px_rgba(0,0,0,0.98)] transition-transform duration-300 hover:-translate-y-1.5">
              {poster ? (
                <img
                  src={poster}
                  alt={movie.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col justify-between p-5">
                  <span className="h-2 w-10 bg-[#E50914]" />
                  <div>
                    <p className="font-display text-xl font-bold text-white">
                      {movie.title}
                    </p>
                    <p className="font-inter mt-1 text-xs text-neutral-400">
                      {movie.year}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-inter rounded bg-[#E50914] px-3 py-1 text-xs font-bold text-white shadow-md">
                {t.ratingLabel}{" "}
                {enrichment?.imdbRating && enrichment.imdbRating !== "N/A"
                  ? enrichment.imdbRating
                  : movie.rating}
              </span>
              <span className="font-inter rounded bg-[#141414] px-3 py-1 text-xs font-semibold text-neutral-200 shadow-sm">
                {t.yearOfPublication}: {movie.year}
              </span>
              {enrichment?.Runtime && enrichment.Runtime !== "N/A" && (
                <span className="font-inter rounded bg-[#141414] px-3 py-1 text-xs font-semibold text-neutral-200 shadow-sm">
                  {enrichment.Runtime}
                </span>
              )}
              {enrichment?.Language && enrichment.Language !== "N/A" && (
                <span className="font-inter rounded bg-[#141414] px-3 py-1 text-xs font-semibold text-neutral-200 shadow-sm">
                  {enrichment.Language}
                </span>
              )}
            </div>

            <h1 className="font-display mt-3 text-3xl font-extrabold leading-tight text-white sm:text-5xl">
              {movie.title}
            </h1>

            <p className="font-inter mt-3 max-w-4xl text-sm leading-relaxed text-neutral-300 sm:text-base">
              {shortValidSummary}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3.5">
              <a
                href={primeVideoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-display inline-flex items-center gap-2.5 rounded-lg bg-[#E50914] px-6 py-3 text-sm font-bold uppercase tracking-wider text-white shadow-[0_12px_30px_rgba(229,9,20,0.35)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#B80710]"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
                <span>{t.watchOnPrime}</span>
              </a>

              <button
                type="button"
                onClick={() => onToggleWatchlist(movie)}
                className={`font-display inline-flex cursor-pointer items-center gap-2 rounded-lg px-6 py-3 text-sm font-bold uppercase tracking-wider shadow-[0_10px_25px_rgba(0,0,0,0.9)] transition-all duration-200 hover:-translate-y-0.5 ${
                  inWatchlist
                    ? "bg-[#E50914] text-white"
                    : "bg-[#141414] text-white hover:bg-[#E50914]"
                }`}
              >
                <span>
                  {inWatchlist ? `✓ ${t.inWatchlist}` : `+ ${t.addToWatchlist}`}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* 2. RECOMMENDED MOVIES: HORIZONTAL LEFT-TO-RIGHT WITH BIG BOLD EDGE ARROWS */}
        <section>
          <div className="mb-6 flex items-center gap-3">
            <h2 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
              {t.recommendedMovies}
            </h2>
          </div>

          {loadingRecs ? (
            <div className="no-scrollbar flex flex-row gap-7 overflow-x-auto pb-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="aspect-[3/4] w-[270px] shrink-0 animate-pulse rounded-xl bg-[#0D0D0D] shadow-[0_14px_34px_rgba(0,0,0,0.95)] sm:w-[300px]"
                />
              ))}
            </div>
          ) : recommendations.length > 0 ? (
            <div className="relative">
              {/* Big Bold Left Arrow on Left Edge */}
              <button
                type="button"
                onClick={() => scrollRecommendations(-1)}
                aria-label="Scroll recommendations left"
                className="absolute left-2 top-1/2 z-20 flex h-14 w-14 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/90 text-white shadow-[0_12px_35px_rgba(0,0,0,0.98)] transition-all duration-200 hover:scale-110 hover:bg-[#E50914] sm:-left-5"
              >
                <svg
                  className="h-7 w-7"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>

              {/* Horizontal Row */}
              <div
                ref={recRowRef}
                className="no-scrollbar flex flex-row gap-7 overflow-x-auto scroll-smooth px-1 py-2 pb-5"
              >
                {recommendations.map((rec) => (
                  <div
                    key={rec.id || rec.title}
                    className="w-[270px] shrink-0 sm:w-[300px]"
                  >
                    <MovieCard
                      movie={rec}
                      onSelect={onSelectMovie}
                      showMatchMeta={true}
                    />
                  </div>
                ))}
              </div>

              {/* Big Bold Right Arrow on Right Edge */}
              <button
                type="button"
                onClick={() => scrollRecommendations(1)}
                aria-label="Scroll recommendations right"
                className="absolute right-2 top-1/2 z-20 flex h-14 w-14 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/90 text-white shadow-[0_12px_35px_rgba(0,0,0,0.98)] transition-all duration-200 hover:scale-110 hover:bg-[#E50914] sm:-right-5"
              >
                <svg
                  className="h-7 w-7"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
            </div>
          ) : (
            <p className="font-inter text-sm text-neutral-400">{t.noRecs}</p>
          )}
        </section>

        {/* 3. DIRECTOR & ACTORS SECTION (Large Visible Faces, Pure Blackish Shadow) */}
        <section className="rounded-2xl bg-[#0A0A0A] p-6 shadow-[0_22px_55px_rgba(0,0,0,0.95)] sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <h2 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
              {t.directorsAndActors}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {movie.director && (
              <PersonCard name={movie.director} role={t.director} />
            )}
            {(movie.cast || []).map((actor) => (
              <PersonCard key={actor} name={actor} role={t.actor} />
            ))}
          </div>
        </section>

        {/* 4. BOTTOM DETAILED STORYLINE + GENRES, THEMES & AWARDS (Storyline with Bold Red Colon :) */}
        <section className="rounded-2xl bg-[#0A0A0A] p-6 shadow-[0_22px_55px_rgba(0,0,0,0.95)] sm:p-8">
          <div className="mb-5">
            <h2 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
              {t.storyline}
              <span className="ml-1 font-extrabold text-[#E50914]">:</span>
            </h2>
          </div>

          <div className="font-inter whitespace-pre-line text-base leading-relaxed text-neutral-200">
            {expandedStoryline}
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-xl bg-[#111111] p-5 shadow-[0_12px_30px_rgba(0,0,0,0.95)]">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#E50914]">
                {t.genres}
              </h3>
              <ul className="mt-3 space-y-2">
                {(movie.genres || []).map((genre) => (
                  <li
                    key={genre}
                    className="font-inter flex items-center gap-2.5 text-sm text-neutral-200"
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E50914]" />
                    <span>{genre}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl bg-[#111111] p-5 shadow-[0_12px_30px_rgba(0,0,0,0.95)]">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#E50914]">
                {t.themes}
              </h3>
              <ul className="mt-3 space-y-2">
                {(movie.themes || []).map((theme) => (
                  <li
                    key={theme}
                    className="font-inter flex items-center gap-2.5 text-sm text-neutral-200"
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E50914]" />
                    <span>{theme}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl bg-[#111111] p-5 shadow-[0_12px_30px_rgba(0,0,0,0.95)]">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#E50914]">
                {t.awardsWon}
              </h3>
              {(movie.awards || []).length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {movie.awards.map((award) => (
                    <li
                      key={award}
                      className="font-inter flex items-center gap-2.5 text-sm text-neutral-200"
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E50914]" />
                      <span>{award}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="font-inter mt-3 text-sm text-neutral-400">
                  {t.noAwards}
                </p>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
