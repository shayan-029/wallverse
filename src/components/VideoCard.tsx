"use client";

import { memo, useRef, useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { VideoItem } from "@/types/video";

interface VideoCardProps {
  video: VideoItem;
  onClick: (video: VideoItem) => void;
}

function VideoCard({ video, onClick }: VideoCardProps) {
  const [videoReady, setVideoReady] = useState(false);
  const [isPlaying, setIsPlaying]   = useState(false);
  const [downloading, setDownloading] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const cardRef  = useRef<HTMLDivElement>(null);

  // Pick the best file for card preview (HD ≤ 1280px, avoid 4K in card)
  const previewFile =
    video.videoFiles.find((f) => f.width <= 1280 && f.quality !== "sd") ??
    video.videoFiles.at(-1);

  // ── Helpers ──────────────────────────────────────────────────────────────

  const startPlay = useCallback(() => {
    const el = videoRef.current;
    if (!el || !previewFile) return;
    if (!el.src) el.src = previewFile.url;
    el.play().catch(() => {});
    setIsPlaying(true);
  }, [previewFile]);

  const stopPlay = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    el.pause();
    el.currentTime = 0;
    setIsPlaying(false);
    setVideoReady(false);
    // Release src so browser frees memory when many cards exist
    el.removeAttribute("src");
    el.load();
  }, []);

  // ── Desktop hover ─────────────────────────────────────────────────────────

  const onMouseEnter = () => startPlay();
  const onMouseLeave = () => stopPlay();

  // ── Mobile: IntersectionObserver viewport autoplay ────────────────────────

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    const isTouchDevice = window.matchMedia("(hover: none)").matches;
    if (!isTouchDevice) return;

    const playObserver = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) startPlay(); else stopPlay(); },
      { threshold: 0.6 },
    );
    playObserver.observe(card);
    return () => playObserver.disconnect();
  }, [startPlay, stopPlay]);

  // ── Download ──────────────────────────────────────────────────────────────

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (downloading) return;
    setDownloading(true);
    const bestFile = video.videoFiles[0];
    if (bestFile?.url) {
      const a = document.createElement("a");
      a.href = bestFile.url;
      a.download = `wallverse-${video.id}.mp4`;
      a.target = "_blank";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
    setTimeout(() => setDownloading(false), 2000);
  };

  // ── Render ────────────────────────────────────────────────────────────────

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  return (
    <motion.div
      ref={cardRef}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25 }}
      className="group relative overflow-hidden rounded-sm cursor-pointer bg-black"
      style={{ aspectRatio: "16/9" }}
      onClick={() => onClick(video)}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {/* Thumbnail */}
      <img
        src={video.thumbnail}
        alt={`Video by ${video.videographerName}`}
        loading="lazy"
        draggable={false}
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
          isPlaying && videoReady ? "opacity-0" : "opacity-100"
        }`}
      />

      {/* Video (src loaded lazily on hover/viewport) */}
      <video
        ref={videoRef}
        muted
        loop
        playsInline
        preload="none"
        onCanPlay={() => setVideoReady(true)}
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
          isPlaying && videoReady ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Play icon hint (center, idle) */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className={`p-3 rounded-full bg-black/30 backdrop-blur-sm border border-white/20 text-white transition-opacity duration-200 ${
          isPlaying ? "opacity-0" : "opacity-0 group-hover:opacity-100"
        }`}>
          <PlayIcon size={20} />
        </div>
      </div>

      {/* Gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />

      {/* Videographer credit */}
      <div className="absolute bottom-0 left-0 right-0 p-3 translate-y-1 group-hover:translate-y-0 opacity-0 group-hover:opacity-100 transition-all duration-300 pointer-events-none">
        <p className="text-white/70 text-xs mb-0.5">Video by</p>
        <p className="text-white font-semibold text-sm truncate">{video.videographerName}</p>
      </div>

      {/* Action buttons — top right */}
      <div className="absolute top-3 right-3 flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
        <motion.button
          whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}
          onClick={handleDownload}
          disabled={downloading}
          className="p-2 rounded-full bg-white/20 backdrop-blur-md border border-white/30 text-white hover:bg-primary hover:border-primary transition-all duration-200 disabled:opacity-50"
          title="Download"
        >
          {downloading ? <SpinnerIcon /> : <DownloadIcon />}
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}
          onClick={(e) => { e.stopPropagation(); onClick(video); }}
          className="p-2 rounded-full bg-white/20 backdrop-blur-md border border-white/30 text-white hover:bg-secondary hover:border-secondary transition-all duration-200"
          title="Watch fullscreen"
        >
          <ExpandIcon />
        </motion.button>
      </div>

      {/* Badges — top left */}
      <div className="absolute top-3 left-3 flex flex-col gap-1 pointer-events-none">
        <span className="px-2 py-0.5 rounded-full bg-black/50 backdrop-blur-md border border-white/10 text-white text-xs font-medium flex items-center gap-1">
          <PlayIcon size={8} />
          {fmt(video.duration)}
        </span>
      </div>
    </motion.div>
  );
}

export default memo(VideoCard);

// ── Icons ──────────────────────────────────────────────────────────────────

function PlayIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <polygon points="5 3 19 12 5 21 5 3" />
    </svg>
  );
}
function DownloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}
function ExpandIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 3 21 3 21 9" />
      <polyline points="9 21 3 21 3 15" />
      <line x1="21" y1="3" x2="14" y2="10" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}
function SpinnerIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="animate-spin">
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}
