"use client";

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { VideoItem } from "@/types/video";

interface VideoModalProps {
  video: VideoItem;
  onClose: () => void;
  onOpen: (v: VideoItem) => void;
}

function buildQueryPool(video: VideoItem, startTag: string): string[] {
  const seen = new Set<string>();
  const pool: string[] = [];
  const add = (q: string) => {
    const t = q.trim().toLowerCase();
    if (t.length > 2 && !seen.has(t)) { seen.add(t); pool.push(q.trim()); }
  };
  add(startTag);
  video.tags.forEach(add);
  const slug = video.pageUrl.replace(/\/$/, "").split("/").pop() ?? "";
  slug.split("-").filter((w) => w.length > 3 && !/^\d+$/.test(w)).slice(0, 3).forEach(add);
  ["nature landscape", "city night", "ocean waves", "people lifestyle",
   "animals wildlife", "travel adventure", "abstract colorful", "mountains",
   "sunset sky", "forest rain", "technology digital", "space stars"].forEach(add);
  return pool;
}

function pickSearchTag(video: VideoItem): string {
  if (video.tags.length > 0) return video.tags[0];
  const slug = video.pageUrl.replace(/\/$/, "").split("/").pop() ?? "";
  const word = slug.split("-").find((w) => w.length > 3 && !/^\d+$/.test(w));
  return word ?? "nature";
}

export default function VideoModal({ video, onClose, onOpen }: VideoModalProps) {
  const videoRef      = useRef<HTMLVideoElement>(null);
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const sentinelRef   = useRef<HTMLDivElement>(null);
  const tagsScrollRef = useRef<HTMLDivElement>(null);
  const abortRef      = useRef<AbortController | null>(null);

  const [relatedVideos,    setRelatedVideos]    = useState<VideoItem[]>([]);
  const [relatedLoading,   setRelatedLoading]   = useState(false);
  const [relatedHasMore,   setRelatedHasMore]   = useState(false);
  const [relatedExhausted, setRelatedExhausted] = useState(false);
  const [activeTag,        setActiveTag]        = useState("");
  const [canScrollLeft,    setCanScrollLeft]    = useState(false);
  const [canScrollRight,   setCanScrollRight]   = useState(true);

  const metaRef = useRef({
    tag: "", page: 1, hasMore: false, loading: false, videoId: "",
    queryPool: [] as string[], queryIdx: 0,
  });
  const seenIds = useRef<Set<string>>(new Set());

  // Chips to display — video's own tags, or slug-derived + fallbacks if none
  const tagChips = useMemo(() => {
    if (video.tags.length > 0) return video.tags.slice(0, 20);
    const slug = video.pageUrl.replace(/\/$/, "").split("/").pop() ?? "";
    const slugWords = slug.split("-").filter((w) => w.length > 3 && !/^\d+$/.test(w)).slice(0, 6);
    return [...slugWords, "nature", "city", "ocean", "mountains", "people", "travel"].slice(0, 10);
  }, [video.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const modalFile =
    video.videoFiles.find((f) => f.width <= 1920 && (f.quality === "hd" || f.quality === "uhd")) ??
    video.videoFiles[0];

  // ── Tag scroll arrows ──────────────────────────────────────────────────────

  const updateTagScrollBtns = useCallback(() => {
    const el = tagsScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
  }, []);

  const scrollTags = useCallback((dir: "left" | "right") => {
    tagsScrollRef.current?.scrollBy({ left: dir === "right" ? 200 : -200, behavior: "smooth" });
  }, []);

  useEffect(() => {
    updateTagScrollBtns();
    const el = tagsScrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateTagScrollBtns);
    ro.observe(el);
    return () => ro.disconnect();
  }, [updateTagScrollBtns, tagChips]);

  // ── Core fetch ─────────────────────────────────────────────────────────────

  const loadRelated = useCallback(async () => {
    const m = metaRef.current;
    if (!m.tag || m.loading) return;

    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;

    m.loading = true;
    setRelatedLoading(true);

    let skipFinally = false;

    try {
      const params = new URLSearchParams({
        query: m.tag, page: m.page.toString(), per_page: "16",
        source: "all", orientation: "all",
      });
      const res = await fetch(`/api/videos?${params}`, { signal });
      if (signal.aborted) return;
      if (!res.ok) return;

      const data = await res.json();
      if (signal.aborted) return;

      const fresh = (data.videos as VideoItem[]).filter(
        (v) => v.id !== m.videoId && !seenIds.current.has(v.id)
      );
      fresh.forEach((v) => seenIds.current.add(v.id));

      if (m.page === 1) setRelatedVideos(fresh);
      else              setRelatedVideos((prev) => [...prev, ...fresh]);

      const apiHasMore = data.hasMore as boolean;

      // Duplicate page but API has more — skip ahead
      if (fresh.length === 0 && apiHasMore && m.page < 20) {
        m.page += 1;
        m.loading = false; // allow recursive call to pass the guard
        skipFinally = true;
        loadRelated();
        return;
      }

      m.hasMore = apiHasMore;
      setRelatedHasMore(apiHasMore);

      // Current query exhausted — rotate to next in pool
      if (!apiHasMore) {
        const nextIdx = m.queryIdx + 1;
        if (nextIdx < m.queryPool.length) {
          m.queryIdx = nextIdx;
          m.tag      = m.queryPool[nextIdx];
          m.page     = 1;
          m.hasMore  = false;
          m.loading  = false; // allow recursive call to pass the guard
          skipFinally = true;
          loadRelated();
          return;
        }
        setRelatedExhausted(true);
      }
    } catch {
      // AbortError or network error — swallow silently
    } finally {
      if (!signal.aborted && !skipFinally) {
        m.loading = false;
        setRelatedLoading(false);
      }
    }
  }, []);

  // ── Reset on video change ──────────────────────────────────────────────────

  useEffect(() => {
    abortRef.current?.abort();
    const tag  = pickSearchTag(video);
    const pool = buildQueryPool(video, tag);
    setActiveTag(tag);
    setRelatedVideos([]);
    setRelatedHasMore(false);
    setRelatedExhausted(false);
    seenIds.current = new Set([video.id]);
    metaRef.current = { tag, page: 1, hasMore: false, loading: false, videoId: video.id, queryPool: pool, queryIdx: 0 };
    loadRelated();
    if (scrollBodyRef.current) scrollBodyRef.current.scrollTop = 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video.id]);

  // ── IntersectionObserver infinite scroll ──────────────────────────────────

  useEffect(() => {
    const sentinel = sentinelRef.current;
    const scrollEl = scrollBodyRef.current;
    if (!sentinel || !scrollEl) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && metaRef.current.hasMore && !metaRef.current.loading) {
          metaRef.current.page += 1;
          loadRelated();
        }
      },
      { root: scrollEl, rootMargin: "600px", threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadRelated]);

  // ── Post-fetch re-check — fills visible area when sentinel stays in zone ──

  const wasLoadingRef = useRef(false);
  useEffect(() => {
    if (relatedLoading) { wasLoadingRef.current = true; return; }
    if (!wasLoadingRef.current) return;
    wasLoadingRef.current = false;
    const id = requestAnimationFrame(() => {
      const m = metaRef.current;
      if (!m.hasMore || m.loading) return;
      const sentinel = sentinelRef.current;
      const scrollEl = scrollBodyRef.current;
      if (!sentinel || !scrollEl) return;
      const { bottom: sBottom } = sentinel.getBoundingClientRect();
      const { bottom: elBottom } = scrollEl.getBoundingClientRect();
      if (sBottom <= elBottom + 600) {
        m.page += 1;
        loadRelated();
      }
    });
    return () => cancelAnimationFrame(id);
  }, [relatedLoading, loadRelated]);

  // ── Tag click ─────────────────────────────────────────────────────────────

  const handleTagClick = (tag: string) => {
    abortRef.current?.abort();
    const pool = buildQueryPool(video, tag);
    setActiveTag(tag);
    setRelatedVideos([]);
    setRelatedHasMore(false);
    setRelatedExhausted(false);
    seenIds.current = new Set([video.id]);
    metaRef.current = { tag, page: 1, hasMore: false, loading: false, videoId: video.id, queryPool: pool, queryIdx: 0 };
    if (scrollBodyRef.current) scrollBodyRef.current.scrollTop = 0;
    loadRelated();
  };

  // ── Global key + scroll lock ───────────────────────────────────────────────

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const handleDownload = () => {
    const best = video.videoFiles[0];
    if (!best) return;
    const a = document.createElement("a");
    a.href = best.url;
    a.download = `wallverse-${video.id}.mp4`;
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/90 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="relative w-full max-w-5xl max-h-[96vh] bg-[#0f172a] rounded-2xl overflow-hidden shadow-2xl flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Close */}
          <button
            onClick={onClose}
            className="absolute top-3 right-3 z-10 p-2 rounded-full bg-black/50 backdrop-blur-md border border-white/10 text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <CloseIcon />
          </button>

          {/* ── Video player ── */}
          <div className="bg-black flex-shrink-0">
            <video
              ref={videoRef}
              src={modalFile?.url}
              controls autoPlay muted loop playsInline
              className="w-full object-contain"
              style={{ maxHeight: "42vh", background: "#000" }}
            />
          </div>

          {/* ── Compact info bar ── */}
          <div className="flex-shrink-0 flex items-center justify-between gap-3 px-5 py-3 border-b border-white/5">
            <div className="min-w-0">
              <a
                href={video.videographerUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="text-white font-semibold text-sm hover:text-primary transition-colors truncate block"
              >
                {video.videographerName}
              </a>
              <div className="flex items-center gap-2 text-slate-500 text-xs mt-0.5">
                <span>{fmt(video.duration)}</span>
                <span>·</span>
                <span>{video.width}×{video.height}</span>
              </div>
            </div>
            <button
              onClick={handleDownload}
              className="cursor-pointer flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-colors flex-shrink-0"
            >
              <DownloadIcon /> Download
            </button>
          </div>

          {/* ── Scrollable body ── */}
          <div ref={scrollBodyRef} className="overflow-y-auto flex-1 min-h-0">

            {/* ── "More like this" header ── */}
            <div className="px-5 pt-4 pb-2">
              <h3 className="text-white font-bold text-sm uppercase tracking-widest opacity-70">
                More like this
              </h3>
            </div>

            {/* ── Scrollable tag chips ── */}
            {tagChips.length > 0 && (
              <div className="relative flex items-center px-5 pb-3 gap-1">
                {/* Left fade + arrow */}
                <div className={`absolute left-5 top-0 bottom-0 w-8 z-10 pointer-events-none bg-gradient-to-r from-[#0f172a] to-transparent transition-opacity ${canScrollLeft ? "opacity-100" : "opacity-0"}`} />
                <button
                  onClick={() => scrollTags("left")}
                  className={`flex-shrink-0 z-20 w-6 h-6 flex items-center justify-center rounded-full bg-white/10 border border-white/10 text-white hover:bg-white/20 transition-all ${canScrollLeft ? "opacity-100" : "opacity-0 pointer-events-none"}`}
                >
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
                </button>

                <div
                  ref={tagsScrollRef}
                  onScroll={updateTagScrollBtns}
                  className="flex gap-2 overflow-x-auto no-scrollbar flex-1 min-w-0"
                >
                  {tagChips.map((tag) => (
                    <button
                      key={tag}
                      onClick={() => handleTagClick(tag)}
                      className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer whitespace-nowrap ${
                        activeTag === tag
                          ? "bg-primary border-primary text-white shadow-sm shadow-primary/30"
                          : "bg-white/5 border-white/10 text-slate-300 hover:border-white/30 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>

                {/* Right fade + arrow */}
                <button
                  onClick={() => scrollTags("right")}
                  className={`flex-shrink-0 z-20 w-6 h-6 flex items-center justify-center rounded-full bg-white/10 border border-white/10 text-white hover:bg-white/20 transition-all ${canScrollRight ? "opacity-100" : "opacity-0 pointer-events-none"}`}
                >
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6" /></svg>
                </button>
                <div className={`absolute right-5 top-0 bottom-0 w-8 z-10 pointer-events-none bg-gradient-to-l from-[#0f172a] to-transparent transition-opacity ${canScrollRight ? "opacity-100" : "opacity-0"}`} />
              </div>
            )}

            <div className="px-5 pb-5">
              {/* Initial skeleton */}
              {relatedLoading && relatedVideos.length === 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="aspect-video rounded-xl bg-white/5 animate-pulse" />
                  ))}
                </div>
              )}

              {/* Related grid */}
              {relatedVideos.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {relatedVideos.map((rv) => (
                    <RelatedVideoCard key={rv.id} video={rv} onOpen={onOpen} />
                  ))}
                </div>
              )}

              {/* Append skeleton */}
              {relatedLoading && relatedVideos.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mt-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="aspect-video rounded-xl bg-white/5 animate-pulse" />
                  ))}
                </div>
              )}

              {/* Empty */}
              {!relatedLoading && relatedVideos.length === 0 && (
                <p className="text-slate-500 text-sm text-center py-10">No related videos found</p>
              )}

              {/* End — only when pool truly exhausted */}
              {relatedExhausted && relatedVideos.length > 0 && !relatedLoading && (
                <p className="text-slate-600 text-xs text-center mt-6 pb-2">All related videos loaded</p>
              )}

              {/* Sentinel */}
              <div ref={sentinelRef} className="h-2 mt-2" />
            </div>

          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

// ── Related video card ────────────────────────────────────────────────────────

function RelatedVideoCard({ video, onOpen }: { video: VideoItem; onOpen: (v: VideoItem) => void }) {
  const [hovered, setHovered] = useState(false);
  const previewFile = video.videoFiles.find((f) => f.quality === "sd") ?? video.videoFiles[video.videoFiles.length - 1];

  return (
    <button
      onClick={() => onOpen(video)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative aspect-video rounded-xl overflow-hidden bg-black group cursor-pointer block w-full"
    >
      {hovered && previewFile ? (
        <video src={previewFile.url} autoPlay muted loop playsInline className="w-full h-full object-cover" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={video.thumbnail} alt="" className="w-full h-full object-cover" />
      )}
      <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
        <div className="w-9 h-9 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="white"><polygon points="5 3 19 12 5 21 5 3" /></svg>
        </div>
      </div>
      <div className="absolute bottom-2 left-2 right-2 flex items-end justify-between opacity-0 group-hover:opacity-100 transition-opacity">
        <span className="text-[10px] text-white/90 bg-black/60 rounded px-1.5 py-0.5 font-medium">
          {Math.floor(video.duration / 60)}:{String(video.duration % 60).padStart(2, "0")}
        </span>
        <span className="text-[10px] text-white/70 bg-black/60 rounded px-1.5 py-0.5 truncate max-w-[60%] text-right">
          {video.videographerName}
        </span>
      </div>
    </button>
  );
}

// ── Icons ─────────────────────────────────────────────────────────────────────

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}
