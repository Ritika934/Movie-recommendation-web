import { useEffect, useState } from "react";
import { fetchMoviePoster } from "../utils/poster";

export default function MovieCard({ movie, onSelect, showMatchMeta = false }) {
  const [poster, setPoster] = useState(null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    let active = true;
    setPoster(null);
    setImgError(false);

    fetchMoviePoster(movie.title, movie.year).then((url) => {
      if (active && url) {
        setPoster(url);
      }
    });

    return () => {
      active = false;
    };
  }, [movie.title, movie.year]);

  const primeUrl = `https://www.primevideo.com/search?phrase=${encodeURIComponent(
    movie.title
  )}`;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(movie)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(movie);
        }
      }}
      className="group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-xl bg-[#0B0B0B] text-left shadow-[0_16px_38px_rgba(0,0,0,0.95)] transition-all duration-300 hover:-translate-y-2 hover:bg-[#121212] hover:shadow-[0_26px_55px_rgba(0,0,0,0.98)] focus:outline-none"
    >
      {/* Poster Frame */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#060606]">
        {poster && !imgError ? (
          <img
            src={poster}
            alt={movie.title}
            loading="lazy"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col justify-between bg-[#090909] p-5">
            <div className="flex items-center justify-between">
              <span className="h-1.5 w-8 bg-[#E50914]" />
              <span className="font-inter text-xs font-semibold text-neutral-400">
                {movie.year}
              </span>
            </div>
            <div>
              <p className="font-display text-xl font-bold leading-snug text-white line-clamp-3">
                {movie.title}
              </p>
              <p className="font-inter mt-1 text-xs text-neutral-400">
                {movie.director}
              </p>
            </div>
          </div>
        )}

        {/* Circular Play Icon: White by default, turns Red on hover, redirects to Amazon Prime */}
        <a
          href={primeUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={`Watch ${movie.title} on Amazon Prime`}
          onClick={(e) => e.stopPropagation()}
          className="absolute right-3 bottom-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-black shadow-[0_8px_24px_rgba(0,0,0,0.9)] transition-all duration-200 hover:scale-110 hover:bg-[#E50914] hover:text-white"
        >
          <svg
            className="h-5 w-5 translate-x-[1px]"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M8 5v14l11-7z" />
          </svg>
        </a>
      </div>

      {/* Card Body (No genre tags, pure blackish tone) */}
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-lg font-bold leading-snug text-white transition-colors group-hover:text-[#E50914] line-clamp-1">
              {movie.title}
            </h3>
            <span className="font-inter shrink-0 text-xs font-medium text-neutral-400">
              {movie.year}
            </span>
          </div>

          <p className="font-inter mt-1.5 text-xs text-neutral-400 line-clamp-1">
            {movie.director}
          </p>
        </div>

        {showMatchMeta && movie.matchReasons?.length > 0 && (
          <p className="font-inter mt-3 border-t border-white/10 pt-2.5 text-[11px] text-neutral-300 line-clamp-1">
            {movie.matchReasons[0]}
          </p>
        )}
      </div>
    </div>
  );
}
