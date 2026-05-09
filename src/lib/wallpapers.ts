import { unstable_cache } from "next/cache";
import {
  WallpaperPhoto, WallpaperResponse,
  SourceFilter, OrientationFilter, SizeFilter, ColorFilter, WallpaperSource,
} from "@/types/wallpaper";

export const QUERY_MAP: Record<string, string> = {
  wallpaper: "wallpaper HD desktop",
  nature: "nature landscape scenery",
  cars: "cars automotive sports car",
  anime: "anime digital art illustration",
  technology: "technology digital futuristic",
  space: "space galaxy cosmos stars nebula",
  architecture: "architecture building cityscape",
  abstract: "abstract art colorful digital",
  mountains: "mountains peak landscape scenic",
  ocean: "ocean sea beach waves",
  city: "city skyline urban night",
  animals: "animals wildlife nature",
};

// ─── Raw API shapes ──────────────────────────────────────────────────────────

interface PexelsPhoto {
  id: number; width: number; height: number; url: string;
  photographer: string; photographer_url: string; avg_color: string; alt: string;
  src: { original: string; large2x: string; large: string; medium: string; tiny: string };
}

interface UnsplashPhoto {
  id: string; width: number; height: number; color: string; alt_description: string | null;
  urls: { raw: string; full: string; regular: string; small: string; thumb: string };
  links: { html: string };
  user: { name: string; links: { html: string } };
}

interface WallhavenPhoto {
  id: string; url: string; path: string;
  dimension_x: number; dimension_y: number;
  category: string; purity: string;
  colors: string[];
  thumbs: { large: string; original: string; small: string };
  uploader?: { username: string };
}

interface OpenversePhoto {
  id: string; title: string | null;
  creator: string | null; creator_url: string | null;
  url: string; thumbnail: string | null;
  foreign_landing_url: string;
  width: number | null; height: number | null;
  license: string;
}

// ─── Normalizers ─────────────────────────────────────────────────────────────

// Build a clean Pexels CDN URL at a specific width — avoids the pre-compressed
// ?h=650&w=940 URLs (which cause double-compression when Next.js re-encodes them).
function pexelsUrl(original: string, width: number): string {
  const base = original.split("?")[0];
  return `${base}?auto=compress&cs=tinysrgb&w=${width}&fit=max`;
}

// Build a clean Unsplash Imgix URL at a specific width — avoids the pre-scaled
// /regular (1080px) URL which is already lossy-compressed by Unsplash.
function unsplashUrl(raw: string, width: number, q = 90): string {
  const base = raw.split("?")[0];
  // Preserve ixid so Unsplash can track attribution
  const ixid = raw.match(/ixid=([^&]+)/)?.[1];
  const id = ixid ? `&ixid=${ixid}` : "";
  return `${base}?w=${width}&q=${q}&auto=format&fit=crop&crop=entropy${id}`;
}

function normalizePexels(p: PexelsPhoto): WallpaperPhoto {
  return {
    id: `pexels-${p.id}`, source: "pexels",
    width: p.width, height: p.height,
    photographerName: p.photographer, photographerUrl: p.photographer_url,
    avgColor: p.avg_color, alt: p.alt || `Photo by ${p.photographer}`,
    urls: {
      original: p.src.original,
      large:    pexelsUrl(p.src.original, 3840), // modal / download
      medium:   pexelsUrl(p.src.original, 1600), // grid card — clean 1600px, no double-compress
      small:    pexelsUrl(p.src.original, 800),
      thumb:    p.src.tiny,
      desktop:  pexelsUrl(p.src.original, 1920),
    },
    pageUrl: p.url,
  };
}

function normalizeUnsplash(p: UnsplashPhoto): WallpaperPhoto {
  return {
    id: `unsplash-${p.id}`, source: "unsplash",
    width: p.width, height: p.height,
    photographerName: p.user.name, photographerUrl: p.user.links.html,
    avgColor: p.color || "#1e293b", alt: p.alt_description || `Photo by ${p.user.name}`,
    urls: {
      original: p.urls.raw,
      large:    unsplashUrl(p.urls.raw, 3840),   // modal / download
      medium:   unsplashUrl(p.urls.raw, 1600),   // grid card — clean 1600px, no double-compress
      small:    unsplashUrl(p.urls.raw, 800),
      thumb:    p.urls.thumb,
      desktop:  unsplashUrl(p.urls.raw, 1920, 85),
    },
    pageUrl: p.links.html,
  };
}

function normalizeWallhaven(p: WallhavenPhoto): WallpaperPhoto {
  const photographer = p.uploader?.username || "Wallhaven";
  return {
    id: `wallhaven-${p.id}`, source: "wallhaven",
    width: p.dimension_x, height: p.dimension_y,
    photographerName: photographer,
    photographerUrl: `https://wallhaven.cc/user/${photographer}`,
    avgColor: p.colors?.[0] || "#1e293b",
    alt: `${p.category} wallpaper`,
    urls: {
      original: p.path, large: p.path,
      medium: p.path, small: p.thumbs.large,
      thumb: p.thumbs.small, desktop: p.path,
    },
    pageUrl: p.url,
  };
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").replace(/&[a-z]+;/gi, " ").trim();
}

function normalizeOpenverse(p: OpenversePhoto): WallpaperPhoto {
  return {
    id: `openverse-${p.id}`, source: "openverse",
    width: p.width || 1920, height: p.height || 1080,
    photographerName: p.creator ? stripHtml(p.creator) : "Unknown",
    photographerUrl: p.creator_url || "",
    avgColor: "#1e293b",
    alt: p.title ? stripHtml(p.title) : "Wallpaper",
    urls: {
      original: p.url, large: p.url,
      medium: p.url,
      small: p.thumbnail || p.url,
      thumb: p.thumbnail || p.url,
      desktop: p.url,
    },
    pageUrl: p.foreign_landing_url || p.url,
  };
}

// ─── Shuffler ────────────────────────────────────────────────────────────────

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const EMPTY = { photos: [] as WallpaperPhoto[], total: 0, hasMore: false } as const;

// ─── Source fetchers ──────────────────────────────────────────────────────────

async function _fetchPexelsCurated(page: number, perPage: number) {
  const apiKey = process.env.PEXELS_API_KEY;
  if (!apiKey) return EMPTY;
  const p = new URLSearchParams({ page: page.toString(), per_page: perPage.toString() });
  const res = await fetch(
    `https://api.pexels.com/v1/curated?${p}`,
    { headers: { Authorization: apiKey }, cache: "no-store", signal: AbortSignal.timeout(8000) }
  );
  if (!res.ok) return EMPTY;
  const data = await res.json();
  const total = (data.total_results as number) || 0;
  return {
    photos: (data.photos as PexelsPhoto[]).map(normalizePexels),
    total,
    hasMore: !!data.next_page,
  };
}

async function _fetchPexels(
  query: string, page: number, perPage: number,
  orientation: string, color?: string, size?: string,
) {
  const apiKey = process.env.PEXELS_API_KEY;
  if (!apiKey) return EMPTY;
  const p = new URLSearchParams({
    query, page: page.toString(), per_page: perPage.toString(),
  });
  if (orientation && orientation !== "all") p.set("orientation", orientation);
  if (color && color !== "all") p.set("color", color);
  if (size && size !== "all") p.set("size", size);
  const res = await fetch(
    `https://api.pexels.com/v1/search?${p}`,
    { headers: { Authorization: apiKey }, cache: "no-store", signal: AbortSignal.timeout(8000) }
  );
  if (!res.ok) return EMPTY;
  const data = await res.json();
  const total = (data.total_results as number) || 0;
  return {
    photos: (data.photos as PexelsPhoto[]).map(normalizePexels),
    total,
    hasMore: !!data.next_page || (total > 0 && page * perPage < total),
  };
}

// Unsplash color names differ from Pexels — map common ones
const UNSPLASH_COLOR_MAP: Record<string, string> = {
  red: "red", orange: "orange", yellow: "yellow", green: "green",
  turquoise: "teal", blue: "blue", violet: "purple", pink: "magenta",
  black: "black", gray: "black_and_white", white: "white",
};

async function _fetchUnsplash(
  query: string, page: number, perPage: number,
  orientation: string, color?: string,
) {
  const accessKey = process.env.UNSPLASH_ACCESS_KEY;
  if (!accessKey) return EMPTY;
  const p = new URLSearchParams({
    query, page: page.toString(), per_page: perPage.toString(),
  });
  if (orientation && orientation !== "all") {
    p.set("orientation", orientation === "square" ? "squarish" : orientation);
  }
  if (color && color !== "all" && UNSPLASH_COLOR_MAP[color]) {
    p.set("color", UNSPLASH_COLOR_MAP[color]);
  }
  const res = await fetch(
    `https://api.unsplash.com/search/photos?${p}`,
    { headers: { Authorization: `Client-ID ${accessKey}` }, cache: "no-store", signal: AbortSignal.timeout(8000) }
  );
  if (!res.ok) return EMPTY;
  const data = await res.json();
  return {
    photos: (data.results as UnsplashPhoto[]).map(normalizeUnsplash),
    total: data.total as number,
    hasMore: page < data.total_pages,
  };
}

// Map Pexels-style color names to Wallhaven hex codes
const WALLHAVEN_COLOR_MAP: Record<string, string> = {
  red: "cc0000", orange: "ea4c00", yellow: "ffff00", green: "00cc00",
  turquoise: "00aba9", blue: "0066cc", violet: "6600ff", pink: "ff00ff",
  brown: "663300", black: "000000", gray: "999999", white: "ffffff",
};

const WALLHAVEN_SIZE_MAP: Record<string, string> = {
  large: "2560x1440", medium: "1920x1080", small: "1280x720",
};

async function _fetchWallhaven(
  query: string, page: number, orientation: string,
  color?: string, size?: string, color2?: string,
) {
  const apiKey = process.env.WALLHAVEN_API_KEY;
  const headers: Record<string, string> = {};
  if (apiKey) headers["X-API-Key"] = apiKey;

  let ratios = "";
  if (orientation === "landscape") ratios = "16x9,16x10,21x9";
  else if (orientation === "portrait") ratios = "9x16,10x16";
  else if (orientation === "square") ratios = "1x1";

  const params = new URLSearchParams({
    q: query,
    page: page.toString(),
    purity: "100",
    categories: "111",
    sorting: "relevance",
    atleast: (size && WALLHAVEN_SIZE_MAP[size]) || "1280x720",
  });
  if (ratios) params.set("ratios", ratios);

  // Build comma-separated color list (Wallhaven supports up to 2 colors)
  const wallhavenColors: string[] = [];
  const resolveColor = (c: string) => {
    if (WALLHAVEN_COLOR_MAP[c]) return WALLHAVEN_COLOR_MAP[c];
    if (c.startsWith("#")) return c.replace("#", "");
    return null;
  };
  if (color && color !== "all") { const h = resolveColor(color); if (h) wallhavenColors.push(h); }
  if (color2 && color2 !== "all") { const h = resolveColor(color2); if (h) wallhavenColors.push(h); }
  if (wallhavenColors.length > 0) params.set("colors", wallhavenColors.join(","));

  const res = await fetch(
    `https://wallhaven.cc/api/v1/search?${params}`,
    { headers, cache: "no-store", signal: AbortSignal.timeout(8000) }
  );
  if (!res.ok) return EMPTY;
  const data = await res.json();
  return {
    photos: (data.data as WallhavenPhoto[]).map(normalizeWallhaven),
    total: (data.meta?.total as number) || 0,
    hasMore: ((data.meta?.current_page as number) || 1) < ((data.meta?.last_page as number) || 1),
  };
}

async function _fetchOpenverse(query: string, page: number, orientation: string) {
  const params = new URLSearchParams({
    q: query,
    page: page.toString(),
    page_size: "20",
    license_type: "all",
    min_width: "1920",
    min_height: "1080",
  });
  if (orientation && orientation !== "all" && orientation !== "square") {
    params.set("orientation", orientation);
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  const token = process.env.OPENVERSE_ACCESS_TOKEN;
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(
    `https://api.openverse.engineering/v1/images/?${params}`,
    { headers, cache: "no-store", signal: AbortSignal.timeout(8000) }
  );
  if (!res.ok) return EMPTY;
  const data = await res.json();
  return {
    photos: (data.results as OpenversePhoto[]).map(normalizeOpenverse),
    total: (data.count as number) || 0,
    hasMore: page < ((data.page_count as number) || 1),
  };
}

// ─── Main resolver ────────────────────────────────────────────────────────────

export async function getWallpapers(params: {
  rawQuery?: string;
  query?: string;
  page?: number;
  pexelsPage?: number;
  unsplashPage?: number;
  wallhavenPage?: number;
  openversePage?: number;
  perPage: number;
  source: SourceFilter;
  orientation: OrientationFilter;
  color?: ColorFilter;
  color2?: ColorFilter;
  size?: SizeFilter;
}): Promise<WallpaperResponse> {
  const query = params.query ??
    (QUERY_MAP[params.rawQuery ?? "wallpaper"] ?? params.rawQuery ?? "wallpaper HD desktop");
  const { perPage, source, orientation } = params;
  const color  = params.color  && params.color  !== "all" ? params.color  : undefined;
  const color2 = params.color2 && params.color2 !== "all" ? params.color2 : undefined;
  const size   = params.size   && params.size   !== "all" ? params.size   : undefined;

  const pexelsPage    = params.pexelsPage    ?? params.page ?? 1;
  const unsplashPage  = params.unsplashPage  ?? params.page ?? 1;
  const wallhavenPage = params.wallhavenPage ?? params.page ?? 1;
  const openversePage = params.openversePage ?? params.page ?? 1;

  const skip = Promise.resolve(EMPTY);

  let photos: WallpaperPhoto[] = [];
  let totalResults = 0;
  const hmp: Partial<Record<WallpaperSource, boolean>> = {
    pexels: false, unsplash: false, wallhaven: false, openverse: false,
  };

  const popular = !query.trim();

  if (source === "pexels") {
    const r = popular
      ? await _fetchPexelsCurated(pexelsPage, Math.min(perPage, 80))
      : await _fetchPexels(query, pexelsPage, Math.min(perPage, 80), orientation, color, size);
    photos = r.photos; totalResults = r.total; hmp.pexels = r.hasMore;

  } else if (source === "unsplash") {
    const r = await _fetchUnsplash(query, unsplashPage, Math.min(perPage, 30), orientation, color);
    photos = r.photos; totalResults = r.total; hmp.unsplash = r.hasMore;

  } else if (source === "wallhaven") {
    const r = await _fetchWallhaven(query, wallhavenPage, orientation, color, size, color2);
    photos = r.photos; totalResults = r.total; hmp.wallhaven = r.hasMore;

  } else if (source === "openverse") {
    const r = await _fetchOpenverse(query, openversePage, orientation);
    photos = r.photos; totalResults = r.total; hmp.openverse = r.hasMore;

  } else {
    const [pR, uR, wR, oR] = await Promise.allSettled([
      pexelsPage   > 0
        ? (popular ? _fetchPexelsCurated(pexelsPage, Math.min(perPage, 80)) : _fetchPexels(query, pexelsPage, Math.min(perPage, 80), orientation, color, size))
        : skip,
      unsplashPage > 0 ? _fetchUnsplash(query, unsplashPage, Math.min(perPage, 30), orientation, color) : skip,
      wallhavenPage > 0 ? _fetchWallhaven(query, wallhavenPage, orientation, color, size, color2) : skip,
      openversePage > 0 ? _fetchOpenverse(query, openversePage, orientation) : skip,
    ]);
    const pr = pR.status === "fulfilled" ? pR.value : EMPTY;
    const ur = uR.status === "fulfilled" ? uR.value : EMPTY;
    const wr = wR.status === "fulfilled" ? wR.value : EMPTY;
    const or = oR.status === "fulfilled" ? oR.value : EMPTY;

    photos = shuffle([...pr.photos, ...ur.photos, ...wr.photos, ...or.photos]);
    totalResults = pr.total + ur.total + wr.total + or.total;
    hmp.pexels    = pexelsPage   > 0 ? pr.hasMore : false;
    hmp.unsplash  = unsplashPage > 0 ? ur.hasMore : false;
    hmp.wallhaven = wallhavenPage > 0 ? wr.hasMore : false;
    hmp.openverse = openversePage > 0 ? or.hasMore : false;
  }

  // Drop images below minimum resolution so only HD+ images reach the UI
  const minDim = size === "large" ? 1920 : 1280;
  photos = photos.filter((p) => Math.max(p.width, p.height) >= minDim);

  return {
    photos,
    totalResults,
    hasMore: Object.values(hmp).some(Boolean),
    page: pexelsPage,
    hasMorePerSource: hmp,
  };
}

// ─── SSR cache ────────────────────────────────────────────────────────────────

// Initial page always fetches large-format (≥ 2560px) landscape images for visual impact
export const getCachedInitialWallpapers = unstable_cache(
  () => getWallpapers({ query: "HD 4K wallpaper", page: 1, perPage: 24, source: "all", orientation: "landscape", size: "large" }),
  ["initial-wallpapers-hd-v3"],
  { revalidate: 3600 }
);
