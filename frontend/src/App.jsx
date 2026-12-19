import { useEffect, useState } from "react";
import HomePage from "./components/HomePage";
import ExplorerPage from "./components/ExplorerPage";
import MovieDetailsPage from "./components/MovieDetailsPage";
import WatchlistDrawer from "./components/WatchlistDrawer";

const EMPTY_QUERY_STATE = {
  input: "",
  activeQuery: "",
  answer: "",
  resultMovies: [],
  classification: "",
  loading: false,
};

function getInitialNavState() {
  const state = window.history.state;
  if (state?.view === "movie" && state.movie) {
    return state;
  }
  if (state?.view === "search" && state.queryResult) {
    return state;
  }
  if (state?.view === "explore") {
    return { view: "explore" };
  }
  if (window.location.hash === "#explore") {
    return { view: "explore" };
  }
  return { view: "home" };
}

export default function App() {
  const [navState, setNavState] = useState(getInitialNavState);
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [language, setLanguage] = useState(() => {
    return localStorage.getItem("aura_lang") || "en";
  });

  const [watchlist, setWatchlist] = useState(() => {
    try {
      const saved = localStorage.getItem("aura_watchlist");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [queryState, setQueryState] = useState(() => {
    const initial = getInitialNavState();
    if (initial.view === "search" && initial.queryResult) {
      return initial.queryResult;
    }
    return EMPTY_QUERY_STATE;
  });

  useEffect(() => {
    if (!window.history.state) {
      window.history.replaceState(
        navState,
        "",
        navState.view === "explore" ? "#explore" : "#home"
      );
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("aura_watchlist", JSON.stringify(watchlist));
  }, [watchlist]);

  useEffect(() => {
    localStorage.setItem("aura_lang", language);
  }, [language]);

  // Browser Back & Forward handling: backing out of search automatically clears query!
  useEffect(() => {
    function handlePopState(event) {
      const state = event.state;
      if (state?.view === "movie" && state.movie) {
        setNavState({ view: "movie", movie: state.movie });
      } else if (state?.view === "search" && state.queryResult) {
        setQueryState(state.queryResult);
        setNavState({ view: "search", queryResult: state.queryResult });
      } else if (state?.view === "explore") {
        setQueryState(EMPTY_QUERY_STATE);
        setNavState({ view: "explore" });
      } else {
        setQueryState(EMPTY_QUERY_STATE);
        setNavState({ view: "home" });
      }
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  function navigateTo(nextState, hash) {
    window.history.pushState(nextState, "", hash);
    setNavState(nextState);
  }

  function handleExplore() {
    setQueryState(EMPTY_QUERY_STATE);
    navigateTo({ view: "explore" }, "#explore");
  }

  function handleGoHome() {
    setQueryState(EMPTY_QUERY_STATE);
    navigateTo({ view: "home" }, "#home");
  }

  function handleQueryExecuted(queryResult) {
    navigateTo(
      { view: "search", queryResult },
      `#search/${encodeURIComponent(queryResult.activeQuery)}`
    );
  }

  function handleSelectMovie(movie) {
    navigateTo(
      { view: "movie", movie },
      `#movie/${encodeURIComponent(movie.title)}`
    );
  }

  function handleToggleWatchlist(movie) {
    setWatchlist((prev) => {
      const exists = prev.some(
        (m) => m.title.toLowerCase() === movie.title.toLowerCase()
      );
      if (exists) {
        return prev.filter(
          (m) => m.title.toLowerCase() !== movie.title.toLowerCase()
        );
      }
      return [movie, ...prev];
    });
  }

  function handleRemoveFromWatchlist(movie) {
    setWatchlist((prev) =>
      prev.filter((m) => m.title.toLowerCase() !== movie.title.toLowerCase())
    );
  }

  return (
    <>
      {navState.view === "movie" && navState.movie ? (
        <MovieDetailsPage
          key={navState.movie.title}
          movie={navState.movie}
          onGoHome={handleGoHome}
          onSelectMovie={handleSelectMovie}
          watchlist={watchlist}
          onToggleWatchlist={handleToggleWatchlist}
          onOpenWatchlist={() => setWatchlistOpen(true)}
          language={language}
          onChangeLanguage={setLanguage}
        />
      ) : navState.view === "explore" || navState.view === "search" ? (
        <ExplorerPage
          onBackHome={handleGoHome}
          onSelectMovie={handleSelectMovie}
          queryState={queryState}
          setQueryState={setQueryState}
          onQueryExecuted={handleQueryExecuted}
          watchlist={watchlist}
          onOpenWatchlist={() => setWatchlistOpen(true)}
          language={language}
          onChangeLanguage={setLanguage}
        />
      ) : (
        <HomePage onExplore={handleExplore} />
      )}

      <WatchlistDrawer
        isOpen={watchlistOpen}
        onClose={() => setWatchlistOpen(false)}
        watchlist={watchlist}
        onOpenMovie={handleSelectMovie}
        onRemove={handleRemoveFromWatchlist}
        language={language}
      />
    </>
  );
}
