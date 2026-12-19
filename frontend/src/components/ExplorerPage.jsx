import { useCallback, useEffect, useRef, useState } from "react";
import MovieCard from "./MovieCard";
import Navbar from "./Navbar";
import { getTranslations } from "../utils/i18n";
import { apiUrl } from "../utils/api";

const POPULAR_SEARCHES = [
  "Inception",
  "Christopher Nolan thrillers",
  "Interstellar",
  "Movies like Shutter Island",
  "Oscar winning sci-fi movies",
  "Leonardo DiCaprio psychological drama",
  "The Dark Knight",
  "Crime dramas with plot twists",
];

const SEARCH_STEPS = [
  "Reading your query...",
  "Exploring movie connections & storylines...",
  "Matching top films for your taste...",
  "Preparing your personalized results...",
];

export default function ExplorerPage({
  onBackHome,
  onSelectMovie,
  queryState,
  setQueryState,
  onQueryExecuted,
  watchlist,
  onOpenWatchlist,
  language,
  onChangeLanguage,
}) {
  const [defaultMovies, setDefaultMovies] = useState([]);
  const [genres, setGenres] = useState([]);
  const [selectedGenre, setSelectedGenre] = useState("All");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [liveSuggestions, setLiveSuggestions] = useState([]);
  const [searchSeconds, setSearchSeconds] = useState(1);

  const searchBoxRef = useRef(null);
  const loadMoreTriggerRef = useRef(null);

  const t = getTranslations(language);
  const { input, activeQuery, answer, resultMovies, loading } = queryState;

  // Live timer (1, 2, 3...) while searching to keep user engaged
  useEffect(() => {
    if (!loading) {
      setSearchSeconds(1);
      return;
    }
    setSearchSeconds(1);
    const interval = setInterval(() => {
      setSearchSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [loading]);

  useEffect(() => {
    fetch(apiUrl("/api/meta"))
      .then((r) => r.json())
      .then((data) => {
        if (data?.genres) {
          setGenres(["All", ...data.genres.slice(0, 14).map((g) => g.name)]);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;

    async function loadMovies() {
      setLoadingCatalog(true);
      try {
        const params = new URLSearchParams({
          limit: "20",
          page: "1",
          sortBy: "rating",
          ...(selectedGenre !== "All" ? { genre: selectedGenre } : {}),
        });
        const res = await fetch(apiUrl(`/api/movies?${params.toString()}`));
        const data = await res.json();
        if (active && data?.movies) {
          setDefaultMovies(data.movies);
          setPage(1);
          setTotalPages(data.totalPages || 1);
        }
      } catch (err) {
        console.error("Failed to load movies:", err);
      } finally {
        if (active) setLoadingCatalog(false);
      }
    }

    loadMovies();
    return () => {
      active = false;
    };
  }, [selectedGenre]);

  const loadNextPage = useCallback(async () => {
    if (loadingMore || loadingCatalog || page >= totalPages) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({
        limit: "20",
        page: String(nextPage),
        sortBy: "rating",
        ...(selectedGenre !== "All" ? { genre: selectedGenre } : {}),
      });
      const res = await fetch(apiUrl(`/api/movies?${params.toString()}`));
      const data = await res.json();
      if (data?.movies) {
        setDefaultMovies((prev) => [...prev, ...data.movies]);
        setPage(nextPage);
      }
    } catch (err) {
      console.error("Failed to auto-load more movies:", err);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, loadingCatalog, page, totalPages, selectedGenre]);

  // Automatic Infinite Scroll as user moves down
  useEffect(() => {
    if (activeQuery || page >= totalPages) return;
    const target = loadMoreTriggerRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadNextPage();
        }
      },
      { rootMargin: "350px" }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [activeQuery, page, totalPages, loadNextPage]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = input.trim();
    if (!trimmed) {
      setLiveSuggestions([]);
      return;
    }

    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          apiUrl(`/api/movies?search=${encodeURIComponent(trimmed)}&limit=6`)
        );
        const data = await res.json();
        if (active && data?.movies) {
          setLiveSuggestions(data.movies);
        }
      } catch {
        // Ignore dropdown preview fetch errors
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [input]);

  async function runQuerySearch(queryText) {
    const trimmed = queryText.trim();
    if (!trimmed) return;

    setDropdownOpen(false);
    setQueryState((prev) => ({
      ...prev,
      input: trimmed,
      activeQuery: trimmed,
      loading: true,
    }));

    try {
      const res = await fetch(apiUrl("/api/query"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmed }),
      });
      const data = await res.json();
      const cleanAnswer = String(data.answer || "")
        .replace(/\*/g, "")
        .trim();
      const movies = data.movies || [];

      const nextResult = {
        input: trimmed,
        activeQuery: trimmed,
        answer: cleanAnswer,
        resultMovies: movies,
        classification: data.classification || "",
        loading: false,
      };

      setQueryState(nextResult);
      if (onQueryExecuted) {
        onQueryExecuted(nextResult);
      }
    } catch (err) {
      console.error("Query search failed:", err);
      const errorResult = {
        input: trimmed,
        activeQuery: trimmed,
        answer:
          "Could not reach the recommendation service. Please verify the server is running.",
        resultMovies: [],
        classification: "error",
        loading: false,
      };
      setQueryState(errorResult);
      if (onQueryExecuted) {
        onQueryExecuted(errorResult);
      }
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    runQuerySearch(input);
  }

  function handleClearSearch() {
    setQueryState({
      input: "",
      activeQuery: "",
      answer: "",
      resultMovies: [],
      classification: "",
      loading: false,
    });
  }

  const showingSearchResults = Boolean(activeQuery);
  const currentStepText =
    SEARCH_STEPS[Math.min(Math.floor((searchSeconds - 1) / 2), SEARCH_STEPS.length - 1)];

  return (
    <div className="min-h-screen bg-[#050505] text-white">
      <Navbar
        onGoHome={onBackHome}
        watchlistCount={watchlist.length}
        onOpenWatchlist={onOpenWatchlist}
        language={language}
        onChangeLanguage={onChangeLanguage}
      />

      <main className="mx-auto w-full max-w-[1680px] px-6 py-10 sm:px-10 lg:px-14">
        {/* Queries & Movie Search Section (Pure Blackish Tone, Zero Blue) */}
        <section className="rounded-xl bg-[#0A0A0A] p-6 shadow-[0_20px_55px_rgba(0,0,0,0.95)] sm:p-8">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            {t.askTitle}
          </h1>

          <div ref={searchBoxRef} className="relative mt-5">
            <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex flex-1 items-center rounded-lg bg-[#040404] shadow-[inset_0_2px_10px_rgba(0,0,0,0.95),0_4px_20px_rgba(0,0,0,0.8)]">
                <span className="font-inter hidden px-4 py-3 text-xs font-bold uppercase tracking-wider text-neutral-400 sm:inline-block">
                  {t.all}
                </span>
                <input
                  type="text"
                  value={input}
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="off"
                  autoComplete="off"
                  onFocus={() => setDropdownOpen(true)}
                  onClick={() => setDropdownOpen(true)}
                  onChange={(e) => {
                    setQueryState((prev) => ({ ...prev, input: e.target.value }));
                    setDropdownOpen(true);
                  }}
                  placeholder={t.searchPlaceholder}
                  className="font-inter w-full bg-transparent px-4 py-3.5 text-sm text-white placeholder-neutral-500 focus:outline-none"
                />
              </div>

              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  className="font-display inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#E50914] px-8 py-3.5 text-sm font-bold uppercase tracking-wider text-white shadow-[0_10px_25px_rgba(229,9,20,0.3)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#B80710] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? t.loading : t.searchBtn}
                </button>

                {showingSearchResults && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="font-inter cursor-pointer rounded-lg bg-[#141414] px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-white shadow-[0_8px_20px_rgba(0,0,0,0.9)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#E50914]"
                  >
                    {t.clearBtn}
                  </button>
                )}
              </div>
            </form>

            {/* Tapped Dropdown List: Red on Hover, Pure Blackish Background */}
            {dropdownOpen && (
              <div className="absolute left-0 right-0 z-30 mt-2 overflow-hidden rounded-lg bg-[#0D0D0D] shadow-[0_24px_60px_rgba(0,0,0,0.98)]">
                {liveSuggestions.length > 0 && (
                  <>
                    <div className="bg-[#070707] px-4 py-2.5">
                      <span className="font-inter text-xs font-extrabold tracking-widest text-[#E50914] uppercase">
                        {t.matchingTitles}
                      </span>
                    </div>
                    <div className="divide-y divide-white/5">
                      {liveSuggestions.map((m) => (
                        <button
                          key={m.id || m.title}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setDropdownOpen(false);
                            onSelectMovie(m);
                          }}
                          className="group flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left transition-colors hover:bg-[#E50914]"
                        >
                          <div className="flex items-center gap-3">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs text-white group-hover:bg-white group-hover:text-black">
                              &#8599;
                            </span>
                            <span className="font-inter text-sm font-medium text-white">
                              {m.title}
                            </span>
                          </div>
                          <span className="font-inter text-xs text-neutral-400 group-hover:text-white/90">
                            {m.year} • {m.director}
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                )}

                <div className="bg-[#070707] px-4 py-2.5">
                  <span className="font-inter text-xs font-extrabold tracking-widest text-[#E50914] uppercase">
                    {t.popularSearches}
                  </span>
                </div>

                <div className="divide-y divide-white/5">
                  {POPULAR_SEARCHES.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        runQuerySearch(item);
                      }}
                      className="group flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[#E50914]"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs text-white group-hover:bg-white group-hover:text-black">
                        &#8599;
                      </span>
                      <span className="font-inter text-sm font-medium text-white">
                        {item}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Active Query Results View */}
        {showingSearchResults ? (
          <section className="mt-12">
            {/* Clearly State in Red What User Asked */}
            <div className="mb-6">
              <p className="font-display text-2xl font-extrabold text-[#E50914] sm:text-3xl">
                {t.youAsked}: &ldquo;{activeQuery}&rdquo;
              </p>
            </div>

            {loading ? (
              /* Engaging Live Retention Searching Box with 1, 2, 3... Counter */
              <div className="rounded-xl bg-[#0A0A0A] p-8 shadow-[0_18px_45px_rgba(0,0,0,0.95)] sm:p-10">
                <div className="flex flex-col items-center justify-center text-center">
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#E50914] font-display text-xl font-extrabold text-white shadow-[0_10px_28px_rgba(229,9,20,0.45)]">
                    {searchSeconds}
                  </div>
                  <p className="font-display text-xl font-bold text-white sm:text-2xl">
                    Searching your query... please wait {Array.from({ length: Math.min(searchSeconds, 5) }, (_, i) => i + 1).join(" ")}...
                  </p>
                  <p className="font-inter mt-2 text-base text-neutral-400">
                    {currentStepText}
                  </p>

                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    {SEARCH_STEPS.map((step, idx) => {
                      const activeStep =
                        Math.min(
                          Math.floor((searchSeconds - 1) / 2),
                          SEARCH_STEPS.length - 1
                        ) >= idx;
                      return (
                        <span
                          key={step}
                          className={`font-inter rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                            activeStep
                              ? "bg-[#E50914] text-white"
                              : "bg-[#141414] text-neutral-500"
                          }`}
                        >
                          {idx + 1}. {step.replace("...", "")}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {answer && (
                  <div className="mb-10 rounded-xl bg-[#0A0A0A] p-6 shadow-[0_18px_45px_rgba(0,0,0,0.95)] sm:p-8">
                    <h2 className="font-display text-lg font-extrabold uppercase tracking-wider text-white sm:text-xl">
                      {t.hereIsResult}<span className="text-[#E50914]">:</span>
                    </h2>
                    <p className="font-inter mt-3 text-lg leading-relaxed text-neutral-200 sm:text-xl">
                      {answer.replace(/\*/g, "")}
                    </p>
                  </div>
                )}

                {resultMovies.length > 0 ? (
                  <>
                    <h3 className="font-display mb-6 text-2xl font-extrabold text-white sm:text-3xl">
                      {t.yourMovies} ({resultMovies.length})
                    </h3>
                    <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                      {resultMovies.map((movie) => (
                        <MovieCard
                          key={movie.id || movie.title}
                          movie={movie}
                          onSelect={onSelectMovie}
                        />
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="rounded-xl bg-[#0A0A0A] p-8 text-center shadow-[0_18px_45px_rgba(0,0,0,0.95)]">
                    <p className="font-inter text-base text-neutral-300">
                      {t.noMatches}
                    </p>
                  </div>
                )}
              </>
            )}
          </section>
        ) : (
          /* Default Movies Catalog View with Automatic Infinite Scroll */
          <section className="mt-12">
            <h2 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {t.exploreMovies}
            </h2>

            {genres.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-3.5">
                {genres.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setSelectedGenre(g)}
                    className={`font-inter cursor-pointer rounded-lg px-5 py-2.5 text-sm font-semibold shadow-[0_8px_22px_rgba(0,0,0,0.9)] transition-all duration-200 hover:-translate-y-0.5 ${
                      selectedGenre === g
                        ? "bg-[#E50914] text-white"
                        : "bg-[#0D0D0D] text-neutral-200 hover:bg-[#E50914] hover:text-white"
                    }`}
                  >
                    {g === "All" ? t.all : g}
                  </button>
                ))}
              </div>
            )}

            {loadingCatalog ? (
              <div className="mt-8 grid grid-cols-1 gap-8 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-[3/4] animate-pulse rounded-xl bg-[#0D0D0D] shadow-[0_14px_34px_rgba(0,0,0,0.95)]"
                  />
                ))}
              </div>
            ) : (
              <>
                <div className="mt-8 grid grid-cols-1 gap-8 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                  {defaultMovies.map((movie) => (
                    <MovieCard
                      key={movie.id || movie.title}
                      movie={movie}
                      onSelect={onSelectMovie}
                    />
                  ))}
                </div>

                {/* Invisible Sentinel for Automatic Infinite Scroll */}
                {page < totalPages && (
                  <div
                    ref={loadMoreTriggerRef}
                    className="mt-10 flex h-16 items-center justify-center"
                  >
                    {loadingMore && (
                      <p className="font-inter text-sm font-medium text-neutral-400">
                        {t.loading}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
