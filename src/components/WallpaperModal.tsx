"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { WallpaperPhoto, WallpaperUrls } from "@/types/wallpaper";

interface WallpaperModalProps {
  photo: WallpaperPhoto;
  onClose: () => void;
  onOpen: (p: WallpaperPhoto) => void;
}

interface DownloadOption {
  label: string;
  urlKey: keyof WallpaperUrls;
  size: string;
}

const SIZE_OPTIONS: DownloadOption[] = [
  { label: "Original", urlKey: "original", size: "Full res" },
  { label: "Large",    urlKey: "large",    size: "~1920px" },
  { label: "Medium",   urlKey: "medium",   size: "~1080px" },
  { label: "Small",    urlKey: "small",    size: "~400px" },
];

const STOP_WORDS = new Set([
  "a","an","the","of","in","at","on","and","or","to","for","is","are","was",
  "with","by","that","this","from","be","as","it","its","into","over","under",
  "up","down","near","have","has","had","not","but","so","if","than","then",
]);

function stripHtml(s: string): string {
  return s.replace(/<[^>]*>/g, " ").replace(/&[a-z]+;/gi, " ").replace(/\s+/g, " ").trim();
}

function extractTags(alt: string): string[] {
  return stripHtml(alt)
    .split(/[\s,.\-–—!?;:()]+/)
    .map((w) => w.toLowerCase().replace(/[^a-z]/g, ""))
    .filter((w) => w.length > 3 && !STOP_WORDS.has(w))
    .filter((w, i, arr) => arr.indexOf(w) === i)
    .slice(0, 12);
}

export default function WallpaperModal({ photo, onClose, onOpen }: WallpaperModalProps) {
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const sentinelRef   = useRef<HTMLDivElement>(null);
  const abortRef      = useRef<AbortController | null>(null);

  const [downloading,    setDownloading]    = useState<string | null>(null);
  const [relatedPhotos,  setRelatedPhotos]  = useState<WallpaperPhoto[]>([]);
  const [relatedLoading, setRelatedLoading] = useState(false);
  const [relatedHasMore, setRelatedHasMore] = useState(false);
  const [activeTag,      setActiveTag]      = useState("");

  // Holds mutable state read by loadRelated to avoid stale closures
  const metaRef = useRef({ tag: "", page: 1, hasMore: false, loading: false, photoId: "" });
  const seenIds = useRef<Set<string>>(new Set());

  const tags = extractTags(photo.alt);

  // ── Core fetch ────────────────────────────────────────────────────────────

  const loadRelated = useCallback(async () => {
    const m = metaRef.current;
    if (!m.tag || m.loading) return;

    // Create a fresh AbortController for this specific fetch
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;

    m.loading = true;
    setRelatedLoading(true);

    try {
      const params = new URLSearchParams({
        query: m.tag, page: m.page.toString(), per_page: "16",
        source: "all", orientation: "all",
      });
      const res = await fetch(`/api/wallpapers?${params}`, { signal });
      if (signal.aborted) return;
      if (!res.ok) return;

      const data = await res.json();
      if (signal.aborted) return;

      const fresh = (data.photos as WallpaperPhoto[]).filter(
        (p) => p.id !== m.photoId && !seenIds.current.has(p.id)
      );
      fresh.forEach((p) => seenIds.current.add(p.id));

      if (m.page === 1) setRelatedPhotos(fresh);
      else              setRelatedPhotos((prev) => [...prev, ...fresh]);

      const apiHasMore = data.hasMore as boolean;

      // If this page was all duplicates but API has more pages, skip to the next
      // page automatically instead of stopping scroll prematurely (max 20 auto-skips).
      if (fresh.length === 0 && apiHasMore && m.page < 20) {
        m.page += 1;
        m.loading = false;
        setRelatedLoading(false);
        loadRelated();
        return;
      }

      m.hasMore = apiHasMore;
      setRelatedHasMore(apiHasMore);
    } catch {
      // AbortError or network error — swallow silently
    } finally {
      // Only reset loading state if this fetch wasn't superseded by a newer one
      if (!signal.aborted) {
        m.loading = false;
        setRelatedLoading(false);
      }
    }
  }, []);

  // ── Reset on photo change ─────────────────────────────────────────────────

  useEffect(() => {
    // Cancel any in-flight fetch from a previous photo (or StrictMode double-run)
    abortRef.current?.abort();

    const tag = tags[0] ?? photo.alt.split(" ").find((w) => w.length > 2) ?? "";
    setActiveTag(tag);
    setRelatedPhotos([]);
    setRelatedHasMore(false);
    seenIds.current = new Set([photo.id]);
    metaRef.current = { tag, page: 1, hasMore: false, loading: false, photoId: photo.id };
    loadRelated();

    if (scrollBodyRef.current) scrollBodyRef.current.scrollTop = 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo.id]);

  // ── IntersectionObserver for infinite scroll inside modal ─────────────────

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
      { root: scrollEl, rootMargin: "400px", threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadRelated]);

  // ── Tag click ─────────────────────────────────────────────────────────────

  const handleTagClick = (tag: string) => {
    abortRef.current?.abort();
    setActiveTag(tag);
    setRelatedPhotos([]);
    setRelatedHasMore(false);
    seenIds.current = new Set([photo.id]);
    metaRef.current = { tag, page: 1, hasMore: false, loading: false, photoId: photo.id };
    if (scrollBodyRef.current) scrollBodyRef.current.scrollTop = 0;
    loadRelated();
  };

  // ── Global key + scroll lock ──────────────────────────────────────────────

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handleKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  // ── Download ──────────────────────────────────────────────────────────────

  const triggerDownload = (imageUrl: string, label: string) => {
    const apiUrl = `/api/download?url=${encodeURIComponent(imageUrl)}&filename=wallverse-${photo.id}-${label.toLowerCase()}.jpg`;
    const link = document.createElement("a");
    link.href = apiUrl;
    link.download = `wallverse-${photo.id}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownload = (urlKey: keyof WallpaperUrls, label: string) => {
    if (downloading) return;
    setDownloading(label);
    triggerDownload(photo.urls[urlKey], label);
    setTimeout(() => setDownloading(null), 1500);
  };


  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/85 backdrop-blur-md" />

      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        transition={{ type: "spring", damping: 25, stiffness: 300 }}
        className="relative z-10 w-full max-w-5xl max-h-[92vh] rounded-3xl overflow-hidden bg-white dark:bg-card border border-slate-200/50 dark:border-white/10 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-20 p-2 rounded-full bg-black/40 backdrop-blur-md border border-white/20 text-white hover:bg-black/60 transition-colors cursor-pointer"
          aria-label="Close"
        >
          <CloseIcon />
        </button>

        {/* Top-left badges */}
        <div className="absolute top-4 left-4 z-20 flex gap-2">
          <span className="px-3 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/20 text-white text-xs font-semibold">
            {photo.width} × {photo.height}
          </span>
        </div>

        {/* Image */}
        <div
          className="relative flex-shrink-0 overflow-hidden bg-black flex items-center justify-center"
          style={{ maxHeight: "50vh" }}
        >
          <Image
            src={photo.urls.large}
            alt={photo.alt}
            width={photo.width}
            height={photo.height}
            className="w-full h-auto object-contain"
            style={{ maxHeight: "50vh" }}
            priority
          />
        </div>

        {/* Scrollable body — IntersectionObserver root */}
        <div ref={scrollBodyRef} className="flex-1 overflow-y-auto bg-white dark:bg-card">

          {/* Photographer + download */}
          <div className="p-5 border-b border-slate-100 dark:border-white/5">
            <div className="flex items-center justify-between mb-5">
              <div>
                <p className="text-slate-400 text-xs uppercase tracking-wider mb-1">Photographer</p>
                <a
                  href={photo.photographerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-gray-900 dark:text-white font-bold text-lg hover:text-primary transition-colors"
                >
                  {photo.photographerName}
                </a>
              </div>
              <div className="flex items-center gap-2">
                <div
                  className="w-8 h-8 rounded-full border-2 border-slate-200 dark:border-white/20 flex-shrink-0"
                  style={{ backgroundColor: photo.avgColor }}
                  title={photo.avgColor}
                />
                <span className="text-slate-400 text-xs font-mono hidden sm:block">{photo.avgColor}</span>
              </div>
            </div>

            {/* Desktop download */}
            <motion.button
              whileHover={{ scale: 1.02, boxShadow: "0 0 24px rgba(99,102,241,0.35)" }}
              whileTap={{ scale: 0.98 }}
              onClick={() => handleDownload("desktop", "Desktop")}
              disabled={!!downloading}
              className={`cursor-pointer w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-2xl font-bold text-base mb-4 transition-all disabled:cursor-wait ${
                downloading === "Desktop"
                  ? "bg-primary/20 border border-primary/50 text-primary"
                  : "bg-gradient-to-r from-primary to-violet-500 text-white shadow-lg shadow-primary/25 hover:from-primary-hover hover:to-violet-600"
              }`}
            >
              {downloading === "Desktop" ? (
                <><SpinnerIcon /> Saving Desktop Wallpaper…</>
              ) : (
                <><MonitorIcon /> Download Desktop Wallpaper (1920 × 1080)</>
              )}
            </motion.button>

            {/* Other sizes */}
            <div>
              <p className="text-slate-400 text-xs uppercase tracking-wider mb-2">Other Sizes</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SIZE_OPTIONS.map(({ label, urlKey, size }) => (
                  <motion.button
                    key={label}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => handleDownload(urlKey, label)}
                    disabled={!!downloading}
                    className={`cursor-pointer flex flex-col items-center gap-1 px-3 py-2.5 rounded-xl border font-medium text-sm transition-all disabled:cursor-wait ${
                      downloading === label
                        ? "bg-primary/20 border-primary/50 text-primary"
                        : "bg-slate-100 dark:bg-navy hover:bg-primary/10 border-slate-200 dark:border-white/10 hover:border-primary/50 text-gray-700 dark:text-slate-300"
                    }`}
                  >
                    <span>{downloading === label ? "⏳" : "⬇"}</span>
                    <span>{downloading === label ? "Saving…" : label}</span>
                    <span className="text-xs text-slate-400">{size}</span>
                  </motion.button>
                ))}
              </div>
            </div>
          </div>

          {/* Tags */}
          {tags.length > 0 && (
            <div className="px-5 pt-4 pb-2 border-b border-slate-100 dark:border-white/5">
              <p className="text-slate-400 text-xs uppercase tracking-wider mb-2">Tags</p>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <button
                    key={tag}
                    onClick={() => handleTagClick(tag)}
                    className={`cursor-pointer px-2.5 py-1 rounded-full text-xs font-medium capitalize transition-all ${
                      activeTag === tag
                        ? "bg-primary text-white border border-primary shadow-sm shadow-primary/30"
                        : "bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-primary/50 hover:text-primary hover:bg-primary/5 dark:hover:bg-primary/10"
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ── More like this — infinite scroll ─────────────────────────── */}
          <div className="px-5 py-4">
            <div className="flex items-center gap-3 mb-4">
              <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                More like this
              </h3>
              <div className="flex-1 h-px bg-slate-200 dark:bg-white/10" />
              {activeTag && (
                <span className="text-xs font-medium text-primary/80 italic">&quot;{activeTag}&quot;</span>
              )}
            </div>

            {/* Initial skeleton */}
            {relatedLoading && relatedPhotos.length === 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="aspect-video rounded-xl bg-slate-100 dark:bg-white/5 animate-pulse" />
                ))}
              </div>
            )}

            {/* Related grid */}
            {relatedPhotos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {relatedPhotos.map((rp) => (
                  <RelatedPhotoCard key={rp.id} photo={rp} onOpen={onOpen} />
                ))}
              </div>
            )}

            {/* Append skeleton */}
            {relatedLoading && relatedPhotos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="aspect-video rounded-xl bg-slate-100 dark:bg-white/5 animate-pulse" />
                ))}
              </div>
            )}

            {/* Empty state */}
            {!relatedLoading && relatedPhotos.length === 0 && activeTag && (
              <p className="text-slate-400 text-sm text-center py-6">No related wallpapers found</p>
            )}

            {/* End of results */}
            {!relatedHasMore && relatedPhotos.length > 0 && !relatedLoading && (
              <p className="text-slate-500 text-xs text-center mt-6 pb-2">
                All related wallpapers loaded
              </p>
            )}

            {/* Sentinel — IntersectionObserver target */}
            <div ref={sentinelRef} className="h-2 mt-2" />
          </div>

        </div>
      </motion.div>
    </motion.div>
  );
}

// ── Related photo card ────────────────────────────────────────────────────────

function RelatedPhotoCard({ photo, onOpen }: { photo: WallpaperPhoto; onOpen: (p: WallpaperPhoto) => void }) {
  return (
    <button
      onClick={() => onOpen(photo)}
      className="relative aspect-video rounded-xl overflow-hidden bg-slate-100 dark:bg-white/5 group cursor-pointer block w-full"
    >
      <Image
        src={photo.urls.medium}
        alt={photo.alt}
        fill
        quality={85}
        className="object-cover transition-transform duration-300 group-hover:scale-105"
        sizes="(max-width: 640px) 50vw, 25vw"
      />
      <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2">
        <span className="text-white text-[10px] font-medium truncate leading-tight">{photo.photographerName}</span>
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

function MonitorIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
      <line x1="8" y1="21" x2="16" y2="21" /><line x1="12" y1="17" x2="12" y2="21" />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="animate-spin">
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}
