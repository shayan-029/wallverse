"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { flushSync } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import Navbar from "@/components/Navbar";
import WallpaperGrid from "@/components/WallpaperGrid";
import WallpaperModal from "@/components/WallpaperModal";
import SkeletonGrid from "@/components/SkeletonGrid";
import WallpaperFilterPanel, { WallpaperFilters } from "@/components/WallpaperFilterPanel";
import {
  WallpaperPhoto, WallpaperResponse,
  SourceFilter, OrientationFilter, WallpaperSource,
} from "@/types/wallpaper";

interface Props {
  initialPhotos: WallpaperPhoto[];
  initialHasMore: boolean;
}

const ALL_SOURCES: WallpaperSource[] = ["pexels", "unsplash", "wallhaven", "openverse"];

function makePages(val = 1): Record<string, number> {
  return Object.fromEntries(ALL_SOURCES.map((s) => [s, val]));
}
function makeHasMore(val = true): Record<string, boolean> {
  return Object.fromEntries(ALL_SOURCES.map((s) => [s, val]));
}


function pexThumb(id: number) {
  return `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=60&h=60&dpr=1`;
}

const CATEGORY_GRADIENTS: Record<string, string> = {
  "hd-background": "from-violet-500 to-purple-600",
  "desktop":       "from-sky-400 to-blue-500",
  "nature":        "from-green-400 to-emerald-600",
  "cute":          "from-pink-300 to-rose-500",
  "4k":            "from-amber-400 to-orange-500",
  "beautiful":     "from-yellow-300 to-amber-500",
  "abstract":      "from-fuchsia-400 to-pink-600",
  "background":    "from-indigo-400 to-blue-600",
  "wall":          "from-stone-400 to-gray-500",
  "blur":          "from-cyan-300 to-sky-500",
  "texture":       "from-amber-300 to-yellow-500",
  "dark":          "from-gray-700 to-gray-900",
  "design":        "from-orange-400 to-red-500",
  "space":         "from-indigo-700 to-purple-900",
  "cars":          "from-red-500 to-orange-600",
  "mountains":     "from-teal-400 to-cyan-600",
  "ocean":         "from-blue-400 to-cyan-500",
  "city":          "from-slate-500 to-gray-700",
  "anime":         "from-purple-400 to-pink-500",
  "animals":       "from-lime-400 to-green-600",
};

const CATEGORIES = [
  { id: "hd-background",  label: "Hd Background",      count: "573.4K", query: "hd background wallpaper",           thumb: pexThumb(1540877)  },
  { id: "desktop",        label: "Desktop Backgrounds", count: "585.7K", query: "desktop background scenery",        thumb: pexThumb(1366919)  },
  { id: "nature",         label: "Nature",              count: "1.7M",   query: "nature landscape scenery",          thumb: pexThumb(572778)   },
  { id: "cute",           label: "Cute Backgrounds",    count: "653.9K", query: "cute aesthetic wallpaper pastel",   thumb: pexThumb(1545590)  },
  { id: "4k",             label: "4k Wallpaper",        count: "84.5K",  query: "4k ultra hd wallpaper",            thumb: pexThumb(1252869)  },
  { id: "beautiful",      label: "Beautiful",           count: "1M",     query: "beautiful scenery landscape",       thumb: pexThumb(1287145)  },
  { id: "abstract",       label: "Background Abstract", count: "630.5K", query: "abstract art colorful digital",     thumb: pexThumb(2110951)  },
  { id: "background",     label: "Background Image",    count: "596.6K", query: "background image wallpaper hd",     thumb: pexThumb(1103970)  },
  { id: "wall",           label: "Wall",                count: "225.3K", query: "wall texture stone brick",          thumb: pexThumb(1591056)  },
  { id: "blur",           label: "Blur",                count: "134.2K", query: "blur bokeh photography lights",     thumb: pexThumb(1261731)  },
  { id: "texture",        label: "Texture",             count: "411.3K", query: "texture pattern surface material",  thumb: pexThumb(1939485)  },
  { id: "dark",           label: "Background Black",    count: "992.5K", query: "dark black background minimal",     thumb: pexThumb(1038628)  },
  { id: "design",         label: "Design",              count: "675.8K", query: "graphic design creative background", thumb: pexThumb(196644)   },
  { id: "space",          label: "Space",               count: "312.8K", query: "space galaxy cosmos stars nebula",  thumb: pexThumb(956981)   },
  { id: "cars",           label: "Car",                 count: "563.2K", query: "cars automotive sports car",        thumb: pexThumb(170811)   },
  { id: "mountains",      label: "Mountains",           count: "428.7K", query: "mountains peak landscape scenic",   thumb: pexThumb(417173)   },
  { id: "ocean",          label: "Ocean",               count: "596.6K", query: "ocean sea beach waves",             thumb: pexThumb(1001682)  },
  { id: "city",           label: "City",                count: "675.8K", query: "city skyline urban night",          thumb: pexThumb(466685)   },
  { id: "anime",          label: "Anime",               count: "258.3K", query: "anime digital art illustration",    thumb: pexThumb(2510428)  },
  { id: "animals",        label: "Animals",             count: "892.3K", query: "animals wildlife nature",           thumb: pexThumb(145939)   },
];

const CATEGORY_QUERY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.query]));

const SOURCE_OPTIONS: { value: SourceFilter; label: string; icon: string }[] = [
  { value: "all",       label: "All Sources", icon: "✦" },
  { value: "pexels",    label: "Vivid",       icon: "🟣" },
  { value: "unsplash",  label: "Artisan",     icon: "🟢" },
  { value: "wallhaven", label: "HQ Walls",    icon: "🟠" },
  { value: "openverse", label: "Commons",     icon: "🔵" },
];



export default function WallpapersClient({ initialPhotos, initialHasMore }: Props) {
  const [photos, setPhotos] = useState<WallpaperPhoto[]>(initialPhotos);
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("");
  const [source, setSource] = useState<SourceFilter>("all");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [selectedPhoto, setSelectedPhoto] = useState<WallpaperPhoto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState<WallpaperFilters>({
    orientation: "landscape",
    size: "large",   // default: show ≥2560px HD/4K images on first visit
    color: "all",
    color2: "all",
  });
  const categoryScrollRef = useRef<HTMLDivElement>(null);

  const pagesRef    = useRef<Record<string, number>>(makePages(1));
  const hasMoreRef  = useRef<Record<string, boolean>>(makeHasMore(initialHasMore));
  const seenIdsRef  = useRef<Set<string>>(new Set(initialPhotos.map((p) => p.id)));
  const sentinelRef = useRef<HTMLDivElement>(null);
  const abortRef    = useRef<AbortController | null>(null);

  const metaRef = useRef({
    hasMore: initialHasMore,
    loadingMore: false,
    loading: false,
    query: "",
    source: "all" as SourceFilter,
    orientation: "landscape" as OrientationFilter,
    color: "all",
    color2: "all",
    size: "all",
  });
  useEffect(() => {
    metaRef.current = {
      hasMore, loadingMore, loading, query, source,
      orientation: filters.orientation,
      color: filters.color,
      color2: filters.color2,
      size: filters.size,
    };
  });

  // ── Core fetch ─────────────────────────────────────────────────────────────

  const fetchWallpapers = useCallback(async (
    q: string,
    pages: Record<string, number>,
    append: boolean,
    src: SourceFilter,
    orient: OrientationFilter,
  ) => {
    if (!append) {
      abortRef.current?.abort();
      abortRef.current = new AbortController();
    }
    const signal = abortRef.current?.signal;

    if (append) flushSync(() => setLoadingMore(true));
    else { setLoading(true); setError(null); }

    try {
      const m = metaRef.current;
      const params = new URLSearchParams({
        query: q, per_page: "24", source: src, orientation: orient,
        color: m.color, color2: m.color2, size: m.size,
      });
      ALL_SOURCES.forEach((s) => params.set(`${s}Page`, String(pages[s] ?? 0)));

      const res = await fetch(`/api/wallpapers?${params}`, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: WallpaperResponse = await res.json();

      const fresh = data.photos.filter((p) => !seenIdsRef.current.has(p.id));
      fresh.forEach((p) => seenIdsRef.current.add(p.id));

      if (data.hasMorePerSource) Object.assign(hasMoreRef.current, data.hasMorePerSource);

      if (append) setPhotos((prev) => [...prev, ...fresh]);
      else setPhotos(fresh);

      setHasMore(data.hasMore);
      metaRef.current.hasMore     = data.hasMore;
      metaRef.current.loadingMore = false;
      metaRef.current.loading     = false;
      setLoading(false);
      setLoadingMore(false);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError("Failed to load wallpapers. Please try again.");
      metaRef.current.loadingMore = false;
      metaRef.current.loading     = false;
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  // ── Advance one page across active sources ─────────────────────────────────

  const loadNextPage = useCallback(() => {
    const m = metaRef.current;
    if (!m.hasMore || m.loadingMore || m.loading) return;

    const activeSrcs = m.source === "all" ? ALL_SOURCES : [m.source as string];
    const pages: Record<string, number> = {};
    for (const s of activeSrcs) {
      if (hasMoreRef.current[s]) {
        pagesRef.current[s] = (pagesRef.current[s] ?? 1) + 1;
        pages[s] = pagesRef.current[s];
      } else {
        pages[s] = 0;
      }
    }

    metaRef.current.loadingMore = true;
    fetchWallpapers(m.query, pages, true, m.source, m.orientation as OrientationFilter);
  }, [fetchWallpapers]);

  // ── Check sentinel and load if visible ────────────────────────────────────

  const checkAndLoad = useCallback(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const { top } = sentinel.getBoundingClientRect();
    if (top <= window.innerHeight * 2.5) {
      loadNextPage();
    }
  }, [loadNextPage]);

  // ── Window scroll listener ────────────────────────────────────────────────

  useEffect(() => {
    const onScroll = () => checkAndLoad();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [checkAndLoad]);

  // ── After-fetch trigger ────────────────────────────────────────────────────

  const fetchJustFinished = useRef(false);
  useEffect(() => {
    if (loadingMore || loading) {
      fetchJustFinished.current = true;
      return;
    }
    if (!fetchJustFinished.current) return;
    fetchJustFinished.current = false;

    let raf = requestAnimationFrame(checkAndLoad);
    return () => cancelAnimationFrame(raf);
  }, [loadingMore, loading, checkAndLoad]);

  // ── Initial preload ────────────────────────────────────────────────────────

  const checkAndLoadRef = useRef(checkAndLoad);
  checkAndLoadRef.current = checkAndLoad;
  useEffect(() => {
    const raf = requestAnimationFrame(() => checkAndLoadRef.current());
    return () => cancelAnimationFrame(raf);
  }, []);

  // ── Reset when filters change ──────────────────────────────────────────────

  const isFirstMount = useRef(true);
  useEffect(() => {
    if (isFirstMount.current) { isFirstMount.current = false; return; }

    abortRef.current?.abort();
    pagesRef.current   = makePages(1);
    hasMoreRef.current = makeHasMore(true);
    seenIdsRef.current = new Set();

    setPhotos([]);
    setHasMore(true);
    setLoadingMore(false);
    metaRef.current = {
      ...metaRef.current,
      hasMore: true, loadingMore: false, loading: false,
      query, source,
      orientation: filters.orientation,
      color: filters.color,
      color2: filters.color2,
      size: filters.size,
    };

    fetchWallpapers(query, makePages(1), false, source, filters.orientation);
  }, [query, source, filters, fetchWallpapers]);

  // ── Stable photo list ──────────────────────────────────────────────────────

  const stablePhotos = useMemo(() => photos, [photos]);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleCategoryClick = useCallback((categoryId: string) => {
    if (categoryId === activeCategory) {
      setActiveCategory("");
      setQuery("");
      setSearchInput("");
    } else {
      setActiveCategory(categoryId);
      setQuery(CATEGORY_QUERY_MAP[categoryId] ?? categoryId);
      setSearchInput("");
    }
  }, [activeCategory]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      setQuery(searchInput.trim());
      setActiveCategory("");
    }
  };

  const handleSearchClear = () => {
    setSearchInput("");
    setActiveCategory("");
    setQuery("");
  };

  const handleRetry = () => {
    pagesRef.current   = makePages(1);
    hasMoreRef.current = makeHasMore(true);
    seenIdsRef.current = new Set();
    fetchWallpapers(query, makePages(1), false, source, filters.orientation);
  };

  const updateScrollButtons = useCallback(() => {
    const el = categoryScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
  }, []);

  const scrollCategories = useCallback((dir: "left" | "right") => {
    const el = categoryScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir === "right" ? 200 : -200, behavior: "smooth" });
  }, []);

  useEffect(() => {
    updateScrollButtons();
    const el = categoryScrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateScrollButtons);
    ro.observe(el);
    return () => ro.disconnect();
  }, [updateScrollButtons]);

  return (
    <div className="min-h-screen bg-white dark:bg-navy transition-colors duration-300">
      <Navbar
        searchInput={searchInput}
        onSearchChange={setSearchInput}
        onSearchSubmit={handleSearchSubmit}
        onSearchClear={handleSearchClear}
        searchPlaceholder="Search for free photos..."
      />

      {/* ── Content shifts right when filter panel is open ───────────────── */}
      <div
        className="transition-[margin-left] duration-300 ease-in-out"
        style={{ marginLeft: filterOpen ? 300 : 0 }}
      >

      {/* ── Sticky filter bar ─────────────────────────────────────────────── */}
      <div className="sticky top-[60px] z-30 bg-white/95 dark:bg-navy/95 backdrop-blur-sm border-b border-gray-100 dark:border-white/5">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 h-12">
            {/* Filter button */}
            {(() => {
              const activeCount = [
                filters.orientation !== "all" ? 1 : 0,
                filters.size !== "all" ? 1 : 0,
                (filters.color !== "all" || filters.color2 !== "all") ? 1 : 0,
              ].reduce((a, b) => a + b, 0);
              return (
                <button
                  onClick={() => setFilterOpen((v) => !v)}
                  className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium border transition-all ${
                    activeCount > 0
                      ? "bg-primary text-white border-primary"
                      : "bg-white dark:bg-white/5 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-white/10 hover:border-gray-300 dark:hover:border-white/20 hover:bg-gray-50 dark:hover:bg-white/10"
                  }`}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                  </svg>
                  <span className="hidden sm:inline">Filters</span>
                  {activeCount > 0 && (
                    <span className="w-4 h-4 rounded-full bg-white/30 text-white text-[10px] font-bold flex items-center justify-center">
                      {activeCount}
                    </span>
                  )}
                </button>
              );
            })()}

            {/* Source dropdown */}
            <DropdownSelect options={SOURCE_OPTIONS} value={source} onChange={setSource} label="Source" />

            <div className="w-px h-4 bg-gray-200 dark:bg-white/10 flex-shrink-0" />

            {/* Category pills */}
            <div className="relative flex items-center flex-1 min-w-0">
              <div className={`absolute left-0 top-0 bottom-0 w-8 z-10 pointer-events-none bg-gradient-to-r from-white dark:from-navy to-transparent transition-opacity ${canScrollLeft ? "opacity-100" : "opacity-0"}`} />
              <button
                onClick={() => scrollCategories("left")}
                aria-label="Scroll left"
                className={`flex-shrink-0 z-20 mr-1 w-7 h-7 flex items-center justify-center rounded-full border border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 text-gray-500 dark:text-gray-400 hover:border-gray-300 transition-all ${canScrollLeft ? "opacity-100" : "opacity-0 pointer-events-none"}`}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </button>

              <div ref={categoryScrollRef} onScroll={updateScrollButtons} className="flex gap-2 overflow-x-auto no-scrollbar flex-1 min-w-0 py-1">
                {CATEGORIES.map(({ id, label, count, thumb }) => {
                  const active = activeCategory === id;
                  const grad = CATEGORY_GRADIENTS[id] ?? "from-gray-400 to-gray-500";
                  return (
                    <button
                      key={id}
                      onClick={() => handleCategoryClick(id)}
                      className={`flex-shrink-0 flex items-center gap-2 pl-1 pr-3 h-9 rounded-full border text-sm transition-all whitespace-nowrap ${
                        active
                          ? "border-gray-900 dark:border-white bg-gray-900 dark:bg-white shadow-sm"
                          : "border-gray-200 dark:border-white/15 bg-white dark:bg-white/5 hover:border-gray-400 dark:hover:border-white/30 hover:shadow-sm"
                      }`}
                    >
                      <div className={`w-7 h-7 rounded-full flex-shrink-0 overflow-hidden bg-gradient-to-br ${grad}`}>
                        <img
                          src={thumb}
                          alt=""
                          className="w-full h-full object-cover"
                          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                        />
                      </div>
                      <span className={`font-medium ${active ? "text-white dark:text-gray-900" : "text-gray-700 dark:text-gray-200"}`}>
                        {label}
                      </span>
                      <span className={`text-xs ${active ? "text-white/60 dark:text-gray-900/60" : "text-gray-400 dark:text-gray-500"}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className={`absolute right-0 top-0 bottom-0 w-8 z-10 pointer-events-none bg-gradient-to-l from-white dark:from-navy to-transparent transition-opacity ${canScrollRight ? "opacity-100" : "opacity-0"}`} />
              <button
                onClick={() => scrollCategories("right")}
                aria-label="Scroll right"
                className={`flex-shrink-0 z-20 ml-1 w-7 h-7 flex items-center justify-center rounded-full border border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 text-gray-500 dark:text-gray-400 hover:border-gray-300 transition-all ${canScrollRight ? "opacity-100" : "opacity-0 pointer-events-none"}`}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Hero — shown only on default browse (no search, no category) ── */}
      {!activeCategory && !query && (
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-6">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
            <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 dark:text-white mb-3 tracking-tight leading-tight">
              Stunning Free Wallpapers
            </h1>
            <p className="text-gray-400 dark:text-gray-400 text-lg max-w-2xl leading-relaxed">
              Millions of high-resolution wallpapers — free to download and use.
            </p>
          </motion.div>
        </div>
      )}

      {/* ── Search label ─────────────────────────────────────────────────── */}
      {(activeCategory || query) && (
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-2 flex items-center gap-3">
          <h1 className="text-xl font-semibold text-gray-800 dark:text-white">
            {activeCategory
              ? `Free ${CATEGORIES.find((c) => c.id === activeCategory)?.label ?? activeCategory} Photos`
              : `Free "${query}" Photos`}
          </h1>
          {activeCategory === "" && query && (
            <button onClick={() => { setActiveCategory(""); setQuery(""); setSearchInput(""); }} className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors">
              ✕ clear
            </button>
          )}
        </div>
      )}

      {/* ── Main grid ────────────────────────────────────────────────────── */}
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <AnimatePresence mode="wait">
          {loading ? (
            <motion.div key="skeleton" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <SkeletonGrid />
            </motion.div>
          ) : error ? (
            <motion.div key="error" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center py-24">
              <p className="text-5xl mb-4">😕</p>
              <p className="text-red-400 text-xl font-semibold mb-2">{error}</p>
              <button onClick={handleRetry} className="mt-4 px-5 py-2 rounded-md bg-primary text-white font-medium hover:bg-primary-hover transition-colors">
                Try Again
              </button>
            </motion.div>
          ) : (
            <motion.div
              key={`grid-${query}-${source}-${filters.orientation}-${filters.color}-${filters.size}`}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}
            >
              <WallpaperGrid photos={stablePhotos} onPhotoClick={setSelectedPhoto} />

              <div ref={sentinelRef} className="py-12 flex flex-col items-center gap-4">
                {loadingMore && (
                  <div className="flex flex-col items-center gap-3">
                    <LoadingRing />
                    <p className="text-gray-400 text-sm">Loading more photos…</p>
                  </div>
                )}
                {!hasMore && stablePhotos.length > 0 && (
                  <p className="text-gray-400 text-sm">You&apos;ve seen all photos</p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Footer ───────────────────────────────────────────────────────── */}
      <footer className="border-t border-gray-100 dark:border-white/5 mt-4">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-base font-bold text-gray-800 dark:text-white">WallVerse</span>
          <p className="text-gray-400 text-sm">Free wallpapers for personal &amp; commercial use</p>
        </div>
      </footer>

      </div>{/* end content shift wrapper */}

      <WallpaperFilterPanel
        open={filterOpen}
        filters={filters}
        onChange={setFilters}
        onClose={() => setFilterOpen(false)}
      />

      <AnimatePresence>
        {selectedPhoto && (
          <WallpaperModal
            photo={selectedPhoto}
            onClose={() => setSelectedPhoto(null)}
            onOpen={(p) => setSelectedPhoto(p)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

// ── DropdownSelect ──────────────────────────────────────────────────────────

function DropdownSelect<T extends string>({
  options, value, onChange, label,
}: {
  options: { value: T; label: string; icon: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const current = options.find((o) => o.value === value);

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 text-sm font-medium hover:border-gray-300 dark:hover:border-white/20 hover:bg-gray-50 dark:hover:bg-white/10 transition-all whitespace-nowrap"
      >
        <span className="text-base leading-none">{current?.icon}</span>
        <span className="hidden sm:inline">{current?.label ?? label}</span>
        <ChevronIcon open={open} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="absolute top-full mt-2 right-0 z-50 bg-white dark:bg-card border border-gray-100 dark:border-white/10 rounded-xl shadow-xl shadow-gray-200/60 dark:shadow-black/40 p-1 min-w-[150px]"
          >
            {options.map((opt) => {
              const active = value === opt.value;
              return (
                <button
                  key={opt.value}
                  onClick={() => { onChange(opt.value); setOpen(false); }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-left transition-colors ${
                    active
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5"
                  }`}
                >
                  <span className="text-base leading-none">{opt.icon}</span>
                  <span className="flex-1">{opt.label}</span>
                  {active && <MiniCheckIcon />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Small UI components ─────────────────────────────────────────────────────

function FilterPill({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold">
      {label}
      <button onClick={onRemove} className="hover:text-red-400 transition-colors">✕</button>
    </span>
  );
}

function LoadingRing() {
  return (
    <div className="relative w-10 h-10">
      <div className="absolute inset-0 rounded-full border-2 border-gray-100 dark:border-white/10" />
      <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" />
    </div>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="12" height="12" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function MiniCheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}
