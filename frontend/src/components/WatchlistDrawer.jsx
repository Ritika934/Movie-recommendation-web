import { useEffect, useState } from "react";
import { fetchMoviePoster } from "../utils/poster";
import { getTranslations } from "../utils/i18n";

function WatchlistRow({ movie, onOpenMovie, onRemove, t }) {
  const [poster, setPoster] = useState(null);

  useEffect(() => {
    let active = true;
    fetchMoviePoster(movie.title, movie.year).then((url) => {
      if (active && url) setPoster(url);
    });
    return () => {
      active = false;
    };
  }, [movie.title, movie.year]);

  return (
    <div className="flex items-center gap-4 rounded-lg bg-[#0E0E0E] p-3 shadow-[0_10px_28px_rgba(0,0,0,0.95)] transition-transform duration-200 hover:-translate-y-0.5">
      <button
        type="button"
        onClick={() => onOpenMovie(movie)}
        className="h-20 w-14 shrink-0 cursor-pointer overflow-hidden rounded bg-[#050505] shadow-[0_6px_16px_rgba(0,0,0,0.95)]"
      >
        {poster ? (
          <img
            src={poster}
            alt={movie.title}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-1 text-center font-display text-[10px] font-bold text-neutral-400">
            {movie.title}
          </div>
        )}
      </button>

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => onOpenMovie(movie)}
          className="font-display block w-full cursor-pointer truncate text-left text-base font-bold text-white hover:text-[#E50914]"
        >
          {movie.title}
        </button>
        <p className="font-inter text-xs text-neutral-400">
          {movie.year} • {movie.director}
        </p>

        <div className="mt-2.5 flex items-center gap-2.5">
          <a
            href={`https://www.primevideo.com/search?phrase=${encodeURIComponent(
              movie.title
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            title={t.play}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white text-black shadow-md transition-colors hover:bg-[#E50914] hover:text-white"
          >
            <svg className="h-3.5 w-3.5 translate-x-[1px]" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          </a>

          <button
            type="button"
            onClick={() => onRemove(movie)}
            className="font-inter cursor-pointer rounded px-2.5 py-1 text-xs font-semibold text-neutral-300 transition-colors hover:bg-[#E50914] hover:text-white"
          >
            {t.remove}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function WatchlistDrawer({
  isOpen,
  onClose,
  watchlist,
  onOpenMovie,
  onRemove,
  language,
}) {
  if (!isOpen) return null;
  const t = getTranslations(language);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/80 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-md flex-col bg-[#080808] p-6 shadow-[-20px_0_60px_rgba(0,0,0,0.98)]">
        <div className="flex items-center justify-between pb-4 shadow-[0_1px_0_rgba(255,255,255,0.08)]">
          <h2 className="font-display text-2xl font-extrabold text-white">
            {t.yourWatchlist} ({watchlist.length})
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="font-inter cursor-pointer rounded-md px-3 py-1 text-lg font-bold text-neutral-300 transition-colors hover:bg-[#E50914] hover:text-white"
          >
            &times;
          </button>
        </div>

        <div className="mt-5 flex-1 space-y-4 overflow-y-auto pr-1">
          {watchlist.length === 0 ? (
            <div className="rounded-lg bg-[#0E0E0E] p-6 text-center shadow-[0_10px_28px_rgba(0,0,0,0.95)]">
              <p className="font-inter text-sm text-neutral-300">
                {t.emptyWatchlist}
              </p>
            </div>
          ) : (
            watchlist.map((movie) => (
              <WatchlistRow
                key={movie.title}
                movie={movie}
                onOpenMovie={(m) => {
                  onClose();
                  onOpenMovie(m);
                }}
                onRemove={onRemove}
                t={t}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
