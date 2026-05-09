"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { flushSync } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import Navbar from "@/components/Navbar";
import VideoGrid from "@/components/VideoGrid";
import VideoModal from "@/components/VideoModal";
import VideoFilterPanel, { VideoFilters, DEFAULT_VIDEO_FILTERS } from "@/components/VideoFilterPanel";
import {
  VideoItem, VideoResponse,
  VideoSource, VideoSourceFilter, VideoOrientationFilter,
} from "@/types/video";
// VideoSourceFilter kept for fetchVideos signature; source is always "all" in this component

interface Props {
  initialVideos: VideoItem[];
  initialHasMore: boolean;
}

const ALL_VIDEO_SOURCES: VideoSource[] = ["pexels", "pixabay"];

function makePages(val = 1): Record<string, number> {
  return Object.fromEntries(ALL_VIDEO_SOURCES.map((s) => [s, val]));
}
function makeHasMore(val = true): Record<string, boolean> {
  return Object.fromEntries(ALL_VIDEO_SOURCES.map((s) => [s, val]));
}


function pexThumb(id: number) {
  return `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=60&h=60&dpr=1`;
}

const VIDEO_CATEGORY_GRADIENTS: Record<string, string> = {
  "trending":   "from-orange-400 to-red-500",
  "nature":     "from-green-400 to-emerald-600",
  "people":     "from-pink-400 to-rose-500",
  "city":       "from-slate-500 to-gray-700",
  "animals":    "from-lime-400 to-green-600",
  "travel":     "from-amber-400 to-orange-500",
  "ocean":      "from-blue-400 to-cyan-500",
  "technology": "from-sky-400 to-blue-600",
  "space":      "from-indigo-700 to-purple-900",
  "cars":       "from-red-500 to-orange-600",
  "mountains":  "from-teal-400 to-cyan-600",
  "abstract":   "from-fuchsia-400 to-pink-600",
};

const VIDEO_CATEGORIES = [
  { id: "trending",   label: "Trending",   count: "2.1M",   query: "nature landscape beautiful",       thumb: pexThumb(1287145) },
  { id: "nature",     label: "Nature",     count: "1.7M",   query: "nature forest landscape",          thumb: pexThumb(572778)  },
  { id: "people",     label: "People",     count: "1.2M",   query: "people lifestyle portrait",        thumb: pexThumb(1024993) },
  { id: "city",       label: "City",       count: "675.8K", query: "city urban street night",          thumb: pexThumb(466685)  },
  { id: "animals",    label: "Animals",    count: "892.3K", query: "animals wildlife nature",          thumb: pexThumb(145939)  },
  { id: "travel",     label: "Travel",     count: "528.3K", query: "travel adventure explore",         thumb: pexThumb(1252869) },
  { id: "ocean",      label: "Ocean",      count: "596.6K", query: "ocean sea waves beach",            thumb: pexThumb(1001682) },
  { id: "technology", label: "Technology", count: "485.2K", query: "technology digital futuristic",    thumb: pexThumb(3861969) },
  { id: "space",      label: "Space",      count: "312.8K", query: "space galaxy cosmos stars",        thumb: pexThumb(956981)  },
  { id: "cars",       label: "Cars",       count: "342.5K", query: "cars racing automotive",           thumb: pexThumb(170811)  },
  { id: "mountains",  label: "Mountains",  count: "428.7K", query: "mountains hiking scenic peak",     thumb: pexThumb(417173)  },
  { id: "abstract",   label: "Abstract",   count: "630.5K", query: "abstract motion colorful art",     thumb: pexThumb(2110951) },
];

const VIDEO_CATEGORY_QUERY_MAP = Object.fromEntries(VIDEO_CATEGORIES.map((c) => [c.id, c.query]));

// Rotation pool for unlimited default-browse scroll — cycles when popular sources run dry
const AUTO_QUERIES = [
  "nature landscape",
  "city night",
  "ocean waves",
  "mountains peak",
  "people portrait",
  "animals wildlife",
  "travel adventure",
  "technology digital",
  "abstract colorful",
  "space stars",
  "sunset sky",
  "forest rain",
];

export default function VideosClient({ initialVideos, initialHasMore }: Props) {
  const [videos, setVideos]             = useState<VideoItem[]>(initialVideos);
  const [query, setQuery]               = useState("");
  const [activeCategory, setActiveCategory] = useState("");
  const [videoFilters, setVideoFilters] = useState<VideoFilters>(DEFAULT_VIDEO_FILTERS);
  const [filterOpen, setFilterOpen]     = useState(false);
  const [loading, setLoading]           = useState(false);
  const [loadingMore, setLoadingMore]   = useState(false);
  const [hasMore, setHasMore]           = useState(initialHasMore);
  const [selectedVideo, setSelectedVideo] = useState<VideoItem | null>(null);
  const [error, setError]               = useState<string | null>(null);
  const [searchInput, setSearchInput]   = useState("");
  const [canScrollLeft, setCanScrollLeft]   = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const pagesRef   = useRef<Record<string, number>>(makePages(1));
  const hasMoreRef = useRef<Record<string, boolean>>(makeHasMore(initialHasMore));
  const seenIdsRef = useRef<Set<string>>(new Set(initialVideos.map((v) => v.id)));
  const sentinelRef = useRef<HTMLDivElement>(null);
  const abortRef   = useRef<AbortController | null>(null);
  const categoryScrollRef = useRef<HTMLDivElement>(null);

  const autoQueryIdxRef   = useRef(0);
  const autoQueryRef      = useRef("");
  const autoFailStreakRef = useRef(0);

  const metaRef = useRef({
    hasMore: initialHasMore,
    loadingMore: false,
    loading: false,
    query: "",
    activeCategory: "",
    source: "all" as VideoSourceFilter,
    orientation: "all" as VideoOrientationFilter,
    minDuration: 0,
    maxDuration: 300,
    resolution: "all",
  });
  useEffect(() => {
    metaRef.current = {
      hasMore, loadingMore, loading, query, activeCategory, source: "all",
      orientation: videoFilters.orientation,
      minDuration: videoFilters.minDuration,
      maxDuration: videoFilters.maxDuration,
      resolution: videoFilters.resolution,
    };
  });

  // ── Core fetch ─────────────────────────────────────────────────────────────

  const fetchVideos = useCallback(async (
    q: string,
    pages: Record<string, number>,
    append: boolean,
    src: VideoSourceFilter,
    orient: VideoOrientationFilter,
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
        resolution: m.resolution,
        minDuration: m.minDuration.toString(),
        maxDuration: m.maxDuration.toString(),
      });
      ALL_VIDEO_SOURCES.forEach((s) => params.set(`${s}Page`, String(pages[s] ?? 0)));

      const res = await fetch(`/api/videos?${params}`, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: VideoResponse = await res.json();

      const fresh = data.videos.filter((v) => !seenIdsRef.current.has(v.id));
      fresh.forEach((v) => seenIdsRef.current.add(v.id));

      if (data.hasMorePerSource) Object.assign(hasMoreRef.current, data.hasMorePerSource);

      if (append) setVideos((prev) => [...prev, ...fresh]);
      else setVideos(fresh);

      setHasMore(data.hasMore);
      metaRef.current.hasMore     = data.hasMore;
      metaRef.current.loadingMore = false;
      metaRef.current.loading     = false;
      setLoading(false);
      setLoadingMore(false);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError("Failed to load videos. Please try again.");
      metaRef.current.loadingMore = false;
      metaRef.current.loading     = false;
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  // ── Advance one page (or rotate to next auto-query in default browse) ────────

  const loadNextPage = useCallback(() => {
    const m = metaRef.current;
    if (m.loadingMore || m.loading) return;

    if (!m.hasMore) {
      // Default browse ran dry — silently rotate to next category query
      if (!m.query && !m.activeCategory && autoFailStreakRef.current < AUTO_QUERIES.length) {
        autoFailStreakRef.current += 1;
        const nextQuery = AUTO_QUERIES[autoQueryIdxRef.current % AUTO_QUERIES.length];
        autoQueryIdxRef.current += 1;
        autoQueryRef.current = nextQuery;
        pagesRef.current   = makePages(1);
        hasMoreRef.current = makeHasMore(true);
        setHasMore(true);
        fetchVideos(nextQuery, makePages(1), true, "all", m.orientation as VideoOrientationFilter);
      }
      return;
    }

    const effectiveQuery = m.query || autoQueryRef.current;
    const activeSrcs = m.source === "all" ? ALL_VIDEO_SOURCES : [m.source as string];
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
    fetchVideos(effectiveQuery, pages, true, m.source, m.orientation as VideoOrientationFilter);
  }, [fetchVideos]);

  // ── IntersectionObserver — fires when sentinel enters viewport preload zone ──

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) loadNextPage(); },
      { rootMargin: "2000px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadNextPage]);

  // ── Post-fetch re-check — auto-fills the viewport after each page loads ──
  // IntersectionObserver only fires on boundary-cross, not while element stays
  // inside the zone. This effect re-calls loadNextPage after every completed
  // fetch so the page keeps filling until the sentinel is truly off-screen.

  const wasLoadingMore = useRef(false);
  useEffect(() => {
    if (loadingMore) { wasLoadingMore.current = true; return; }
    if (!wasLoadingMore.current) return;
    wasLoadingMore.current = false;
    const id = requestAnimationFrame(() => {
      const sentinel = sentinelRef.current;
      if (!sentinel) return;
      const { top } = sentinel.getBoundingClientRect();
      if (top <= window.innerHeight * 3) loadNextPage();
    });
    return () => cancelAnimationFrame(id);
  }, [loadingMore, loadNextPage]);

  // ── Category scroll arrows ─────────────────────────────────────────────────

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

  // ── Reset on filter change ─────────────────────────────────────────────────

  const filterIsFirstMount = useRef(true);
  useEffect(() => {
    if (filterIsFirstMount.current) { filterIsFirstMount.current = false; return; }

    abortRef.current?.abort();
    pagesRef.current   = makePages(1);
    hasMoreRef.current = makeHasMore(true);
    seenIdsRef.current = new Set();
    autoQueryRef.current      = "";
    autoQueryIdxRef.current   = 0;
    autoFailStreakRef.current  = 0;

    setVideos([]);
    setHasMore(true);
    setLoadingMore(false);
    metaRef.current = {
      ...metaRef.current,
      hasMore: true, loadingMore: false, loading: false, query, source: "all" as VideoSourceFilter,
      orientation: videoFilters.orientation,
      minDuration: videoFilters.minDuration,
      maxDuration: videoFilters.maxDuration,
      resolution: videoFilters.resolution,
    };

    fetchVideos(query, makePages(1), false, "all", videoFilters.orientation);
  }, [query, videoFilters, fetchVideos]);

  // ── Stable video list ──────────────────────────────────────────────────────

  const stableVideos = useMemo(() => videos, [videos]);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const resetAutoQuery = () => {
    autoQueryRef.current     = "";
    autoQueryIdxRef.current  = 0;
    autoFailStreakRef.current = 0;
  };

  const handleCategoryClick = useCallback((id: string) => {
    resetAutoQuery();
    if (id === activeCategory) {
      setActiveCategory("");
      setQuery("");
      setSearchInput("");
    } else {
      setActiveCategory(id);
      setQuery(VIDEO_CATEGORY_QUERY_MAP[id] ?? id);
      setSearchInput("");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategory]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) { resetAutoQuery(); setQuery(searchInput.trim()); setActiveCategory(""); }
  };

  const handleSearchClear = () => {
    resetAutoQuery();
    setSearchInput("");
    setActiveCategory("");
    setQuery("");
  };

  const handleRetry = () => {
    pagesRef.current   = makePages(1);
    hasMoreRef.current = makeHasMore(true);
    seenIdsRef.current = new Set();
    fetchVideos(query, makePages(1), false, "all", videoFilters.orientation);
  };



  return (
    <div className="min-h-screen bg-white dark:bg-navy transition-colors duration-300">
      <Navbar
        searchInput={searchInput}
        onSearchChange={setSearchInput}
        onSearchSubmit={handleSearchSubmit}
        onSearchClear={handleSearchClear}
        searchPlaceholder="Search videos..."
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
                videoFilters.orientation !== "all" ? 1 : 0,
                videoFilters.resolution !== "all" ? 1 : 0,
                videoFilters.minDuration > 0 || videoFilters.maxDuration < 300 ? 1 : 0,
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
                {VIDEO_CATEGORIES.map(({ id, label, count, thumb }) => {
                  const active = activeCategory === id;
                  const grad = VIDEO_CATEGORY_GRADIENTS[id] ?? "from-gray-400 to-gray-500";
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
              Stunning Free Videos
            </h1>
            <p className="text-gray-400 dark:text-gray-400 text-lg max-w-2xl leading-relaxed">
              Explore millions of cinematic stock videos — free to download and use.
            </p>
          </motion.div>
        </div>
      )}

      {/* ── Search label ─────────────────────────────────────────────────── */}
      {(activeCategory || query) && (
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-2 flex items-center gap-3">
          <h1 className="text-xl font-semibold text-gray-800 dark:text-white">
            {activeCategory
              ? `Free ${VIDEO_CATEGORIES.find((c) => c.id === activeCategory)?.label ?? activeCategory} Videos`
              : `Free "${query}" Videos`}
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
              <VideoSkeletonGrid />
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
              key={`grid-${query}-${videoFilters.orientation}-${videoFilters.resolution}-${videoFilters.minDuration}-${videoFilters.maxDuration}`}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}
            >
              <VideoGrid videos={stableVideos} onVideoClick={setSelectedVideo} />

              {stableVideos.length === 0 && !loading && (
                <div className="text-center py-24">
                  <p className="text-5xl mb-4">🎬</p>
                  <p className="text-gray-400 text-lg">No videos found. Try a different search.</p>
                </div>
              )}

              <div ref={sentinelRef} className="py-12 flex flex-col items-center gap-4">
                {loadingMore && (
                  <div className="flex flex-col items-center gap-3">
                    <LoadingRing />
                    <p className="text-gray-400 text-sm">Loading more videos…</p>
                  </div>
                )}
                {!hasMore && stableVideos.length > 0 && (query || activeCategory) && (
                  <p className="text-gray-400 text-sm">You&apos;ve seen all videos</p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer */}
      <footer className="border-t border-gray-100 dark:border-white/5 mt-4">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-base font-bold text-gray-800 dark:text-white">WallVerse</span>
          <p className="text-gray-400 text-sm">Free stock videos for personal &amp; commercial use</p>
        </div>
      </footer>

      </div>{/* end content shift wrapper */}

      <VideoFilterPanel
        open={filterOpen}
        filters={videoFilters}
        onChange={setVideoFilters}
        onClose={() => setFilterOpen(false)}
      />

      <AnimatePresence>
        {selectedVideo && (
          <VideoModal
            video={selectedVideo}
            onClose={() => setSelectedVideo(null)}
            onOpen={(v) => setSelectedVideo(v)}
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
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const current = options.find((o) => o.value === value);

  return (
    <div ref={ref} className="relative">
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
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-left transition-colors ${
                    active
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-slate-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-white/5"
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

// ── Small UI ────────────────────────────────────────────────────────────────

function VideoSkeletonGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {Array.from({ length: 12 }).map((_, i) => (
        <div key={i} className="rounded-2xl bg-indigo-100/60 dark:bg-white/5 animate-pulse" style={{ aspectRatio: "16/9" }} />
      ))}
    </div>
  );
}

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
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`}>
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
