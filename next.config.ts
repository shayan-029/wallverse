import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    minimumCacheTTL: 86400,
    deviceSizes: [640, 828, 1080, 1200, 1600, 1920, 2560, 3840],
    remotePatterns: [
      { protocol: "https", hostname: "images.pexels.com",     pathname: "/**" },
      { protocol: "https", hostname: "images.unsplash.com",   pathname: "/**" },
      { protocol: "https", hostname: "w.wallhaven.cc",        pathname: "/**" },
      { protocol: "https", hostname: "th.wallhaven.cc",       pathname: "/**" },
      // Wikimedia (Openverse partner)
      { protocol: "https", hostname: "upload.wikimedia.org",  pathname: "/**" },
      { protocol: "https", hostname: "*.wikimedia.org",       pathname: "/**" },
      // Flickr (Openverse partner) — live.staticflickr.com, farm*.staticflickr.com, etc.
      { protocol: "https", hostname: "*.staticflickr.com",    pathname: "/**" },
      { protocol: "https", hostname: "live.staticflickr.com", pathname: "/**" },
      // Openverse API thumbnails
      { protocol: "https", hostname: "api.openverse.org",     pathname: "/**" },
      { protocol: "https", hostname: "api.openverse.engineering", pathname: "/**" },
      // Other common Openverse CDN sources
      { protocol: "https", hostname: "images.rawpixel.com",   pathname: "/**" },
      { protocol: "https", hostname: "burst.shopifycdn.com",  pathname: "/**" },
    ],
  },
};

export default nextConfig;
