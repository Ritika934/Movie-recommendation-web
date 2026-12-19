import { useEffect, useState } from "react";
import { fetchMoviePoster } from "../utils/poster";
import { apiUrl } from "../utils/api";

export default function HomePage({ onExplore }) {
  const [collageMovies, setCollageMovies] = useState([]);

  useEffect(() => {
    let active = true;

    async function loadCollage() {
      try {
        const res = await fetch(apiUrl("/api/movies?limit=15&sortBy=rating"));
        const data = await res.json();

        if (!active || !data?.movies?.length) return;

        setCollageMovies(
          data.movies.map((m) => ({
            id: m.id,
            title: m.title,
            year: m.year,
            poster: null,
          }))
        );

        const withPosters = await Promise.all(
          data.movies.map(async (m) => ({
            id: m.id,
            title: m.title,
            year: m.year,
            poster: await fetchMoviePoster(m.title, m.year),
          }))
        );

        if (active) {
          setCollageMovies(withPosters);
        }
      } catch (err) {
        console.error("Failed to load collage movies:", err);
      }
    }

    loadCollage();
    return () => {
      active = false;
    };
  }, []);

  const tiles =
    collageMovies.length > 0
      ? collageMovies
      : Array.from({ length: 15 }, (_, i) => ({
          id: `slot-${i}`,
          title: "",
          year: "",
          poster: null,
        }));

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#050505] text-white flex flex-col justify-between">
      {/* Blurred & Darkened Dynamic Movie Photo Collage Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="grid grid-cols-3 md:grid-cols-5 gap-4 p-4 scale-105 blur-[3px] brightness-50 contrast-125">
          {tiles.map((movie, idx) => (
            <div
              key={movie.id || idx}
              className="aspect-[3/4] w-full overflow-hidden rounded-lg bg-[#0B0B0E] shadow-[0_12px_30px_rgba(0,0,0,0.9)]"
            >
              {movie.poster ? (
                <img
                  src={movie.poster}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col justify-between bg-[#0F0506] p-3">
                  <span className="h-1.5 w-6 bg-[#E50914]" />
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-zinc-500 line-clamp-2">
                    {movie.title || "AURA"}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Solid dark scrim for contrast (Black only) */}
        <div className="absolute inset-0 bg-black/75" />
      </div>

      {/* Top-Left Brand: AURA */}
      <header className="relative z-10 w-full px-6 py-7 sm:px-12 sm:py-8">
        <div className="inline-flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded bg-[#E50914] font-display text-lg font-extrabold text-black"
          >
            A
          </span>
          <span className="font-display text-2xl font-extrabold tracking-[0.18em] text-white uppercase">
            AURA
          </span>
        </div>
      </header>

      {/* Center Catchy & Meaningful Copy */}
      <main className="relative z-10 mx-auto flex max-w-4xl flex-1 flex-col items-center justify-center px-6 py-8 text-center">
        <h1 className="font-display text-4xl font-extrabold leading-[1.35] tracking-tight text-white sm:text-6xl md:text-7xl">
          <span className="block pb-2">Stop Searching.</span>
          <span className="block pb-2 text-[#E50914]">Get Recommended.</span>
        </h1>

        <p className="font-inter mt-6 max-w-2xl text-base leading-relaxed text-zinc-300 sm:text-xl">
          Answering your complex movie queries — uncovering the exact film
          tailored to your taste, mood, and favorite storytellers.
        </p>
      </main>

      {/* Bottom Explore Button */}
      <footer className="relative z-10 flex w-full flex-col items-center justify-center px-6 pb-14 pt-6 sm:pb-16">
        <button
          type="button"
          onClick={onExplore}
          className="font-display group inline-flex cursor-pointer items-center gap-3 rounded-md bg-[#E50914] px-10 py-4 text-base font-bold uppercase tracking-[0.12em] text-white shadow-[0_14px_35px_rgba(229,9,20,0.35)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#B80710] active:bg-[#99050D] focus:outline-none"
        >
          <span>Let&apos;s Explore</span>
          <svg
            className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </button>
      </footer>
    </div>
  );
}
