"use client";

import { useState, memo } from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import { WallpaperPhoto } from "@/types/wallpaper";

interface WallpaperCardProps {
  photo: WallpaperPhoto;
  onClick: (photo: WallpaperPhoto) => void;
}

function WallpaperCard({ photo, onClick }: WallpaperCardProps) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (downloading) return;
    setDownloading(true);
    try {
      const url = `/api/download?url=${encodeURIComponent(photo.urls.large)}&filename=wallverse-${photo.id}.jpg`;
      const link = document.createElement("a");
      link.href = url;
      link.download = `wallverse-${photo.id}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setTimeout(() => setDownloading(false), 1500);
    }
  };

  const imgClass = `w-full h-auto object-cover transition-transform duration-500 group-hover:scale-105 ${imageLoaded ? "opacity-100" : "opacity-0"}`;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25 }}
      className="group relative overflow-hidden rounded-sm cursor-pointer"
      onClick={() => onClick(photo)}
      style={{ backgroundColor: photo.avgColor }}
    >
      {/* Openverse images come from unpredictable external CDNs (Flickr, Wikimedia, etc.)
          Using a plain <img> avoids Next.js hostname-allowlist errors for those sources. */}
      {photo.source === "openverse" ? (
        <img
          src={photo.urls.medium}
          alt={photo.alt}
          loading="lazy"
          className={imgClass}
          onLoad={() => setImageLoaded(true)}
          style={{ width: "100%", height: "auto", display: "block" }}
        />
      ) : (
        <Image
          src={photo.urls.medium}
          alt={photo.alt}
          width={photo.width}
          height={photo.height}
          loading="lazy"
          quality={90}
          className={imgClass}
          onLoad={() => setImageLoaded(true)}
          sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, (max-width: 1279px) 33vw, 25vw"
        />
      )}

      {/* Colour-matched shimmer while image loads */}
      {!imageLoaded && (
        <div
          className="absolute inset-0 animate-pulse"
          style={{ backgroundColor: photo.avgColor, opacity: 0.7 }}
        />
      )}

      {/* Hover overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300">
        <div className="absolute bottom-0 left-0 right-0 p-3">
          <p className="text-white/70 text-xs mb-0.5">Photo by</p>
          <p className="text-white font-semibold text-sm truncate">{photo.photographerName}</p>
        </div>

        <div className="absolute top-3 right-3 flex flex-col gap-2">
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
            onClick={(e) => { e.stopPropagation(); onClick(photo); }}
            className="p-2 rounded-full bg-white/20 backdrop-blur-md border border-white/30 text-white hover:bg-secondary hover:border-secondary transition-all duration-200"
            title="Preview"
          >
            <ExpandIcon />
          </motion.button>
        </div>

        <div className="absolute top-3 left-3 flex flex-col gap-1">
          <span className="px-2 py-0.5 rounded-full bg-black/40 backdrop-blur-md border border-white/10 text-white text-xs font-medium">
            {photo.width >= 3840 ? "4K" : photo.width >= 1920 ? "FHD" : "HD"}
          </span>
        </div>
      </div>
    </motion.div>
  );
}

export default memo(WallpaperCard);

function DownloadIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>;
}
function ExpandIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 3 21 3 21 9" /><polyline points="9 21 3 21 3 15" /><line x1="21" y1="3" x2="14" y2="10" /><line x1="3" y1="21" x2="10" y2="14" /></svg>;
}
function SpinnerIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="animate-spin"><path d="M21 12a9 9 0 1 1-6.219-8.56" /></svg>;
}
