import { useEffect, useRef, useState } from "react";
import { LANGUAGES, getTranslations } from "../utils/i18n";

export default function Navbar({
  onGoHome,
  watchlistCount,
  onOpenWatchlist,
  language,
  onChangeLanguage,
}) {
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef(null);
  const t = getTranslations(language);
  const currentLang = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];

  useEffect(() => {
    function handleOutside(e) {
      if (langRef.current && !langRef.current.contains(e.target)) {
        setLangOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  return (
    <header className="sticky top-0 z-40 bg-[#050505]/95 shadow-[0_10px_30px_rgba(0,0,0,0.95)] backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-[1680px] items-center justify-between px-6 py-4 sm:px-10 lg:px-14">
        {/* Left: Brand Logo */}
        <button
          type="button"
          onClick={onGoHome}
          className="inline-flex cursor-pointer items-center gap-3 transition-transform duration-200 hover:-translate-y-0.5"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded bg-[#E50914] font-display text-lg font-extrabold text-black shadow-[0_4px_14px_rgba(229,9,20,0.45)]">
            A
          </span>
          <span className="font-display text-2xl font-extrabold tracking-[0.18em] text-white uppercase">
            AURA
          </span>
        </button>

        {/* Right: Borderless Text Buttons with Pure Black Rectangular Shadow on Hover */}
        <div className="flex items-center gap-3 sm:gap-5">
          <button
            type="button"
            onClick={onOpenWatchlist}
            className="font-inter inline-flex cursor-pointer items-center gap-2.5 rounded-md px-4 py-2 text-xs font-bold uppercase tracking-wider text-neutral-200 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#121212] hover:text-white hover:shadow-[0_10px_25px_rgba(0,0,0,0.95)] sm:text-sm"
          >
            <svg
              className="h-4 w-4 text-[#E50914]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
            </svg>
            <span>{t.watchlist}</span>
            {watchlistCount > 0 && (
              <span className="rounded bg-[#E50914] px-1.5 py-0.5 text-[11px] font-extrabold text-white">
                {watchlistCount}
              </span>
            )}
          </button>

          <div ref={langRef} className="relative">
            <button
              type="button"
              onClick={() => setLangOpen((prev) => !prev)}
              className="font-inter inline-flex cursor-pointer items-center gap-2 rounded-md px-4 py-2 text-xs font-bold uppercase tracking-wider text-neutral-200 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#121212] hover:text-white hover:shadow-[0_10px_25px_rgba(0,0,0,0.95)] sm:text-sm"
            >
              <span>{currentLang.short}</span>
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

            {langOpen && (
              <div className="absolute right-0 z-50 mt-2 w-48 overflow-hidden rounded-md bg-[#0D0D0D] shadow-[0_18px_40px_rgba(0,0,0,0.98)]">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => {
                      onChangeLanguage(lang.code);
                      setLangOpen(false);
                    }}
                    className={`font-inter flex w-full cursor-pointer items-center justify-between px-4 py-2.5 text-left text-sm transition-colors ${
                      language === lang.code
                        ? "bg-[#E50914] font-bold text-white"
                        : "bg-transparent text-neutral-200 hover:bg-[#E50914] hover:text-white"
                    }`}
                  >
                    <span>{lang.label}</span>
                    <span className="text-xs font-bold opacity-80">
                      {lang.short}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
