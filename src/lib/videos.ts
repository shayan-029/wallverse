import { unstable_cache } from "next/cache";
import {
  VideoItem, VideoFile, VideoResponse,
  VideoSource, VideoSourceFilter, VideoOrientationFilter, VideoResolutionFilter,
} from "@/types/video";

// ─── Raw API shapes ───────────────────────────────────────────────────────────

interface PexelsVideoFile {
  id: number; quality: string; file_type: string;
  width: number | null; height: number | null; link: string;
}
interface PexelsVideo {
  id: number; width: number; height: number; duration: number;
  url: string; image: string; tags: string[];
  user: { id: number; name: string; url: string };
  video_files: PexelsVideoFile[];
}

interface PixabayVariant { url: string; width: number; height: number; size: number; thumbnail: string; }
interface PixabayVideoHit {
  id: number; pageURL: string; tags: string; duration: number;
  videos: { large: PixabayVariant; medium: PixabayVariant; small: PixabayVariant; tiny: PixabayVariant };
  user: string; user_id: number;
}

// ─── Normalizers ──────────────────────────────────────────────────────────────

function normalizePexelsVideo(v: PexelsVideo): VideoItem {
  const files: VideoFile[] = v.video_files
    .filter((f) => f.file_type === "video/mp4" && f.link)
    .sort((a, b) => (b.width ?? 0) - (a.width ?? 0))
    .map((f) => ({
      quality: f.quality === "uhd" ? "uhd" : f.quality === "hd" ? "hd" : "sd",
      url: f.link,
      width: f.width ?? v.width,
      height: f.height ?? v.height,
    } as VideoFile));

  return {
    id: `pexels-${v.id}`,
    source: "pexels",
    width: v.width,
    height: v.height,
    duration: v.duration,
    thumbnail: v.image,
    videoFiles: files,
    videographerName: v.user.name,
    videographerUrl: v.user.url,
    pageUrl: v.url,
    tags: v.tags ?? [],
  };
}

function normalizePixabayVideo(v: PixabayVideoHit): VideoItem {
  const ordered = [
    { data: v.videos.large,  quality: "hd" as const },
    { data: v.videos.medium, quality: "hd" as const },
    { data: v.videos.small,  quality: "sd" as const },
    { data: v.videos.tiny,   quality: "sd" as const },
  ];
  const files: VideoFile[] = ordered
    .filter(({ data }) => data?.url)
    .map(({ data, quality }) => ({ quality, url: data.url, width: data.width, height: data.height }));

  const thumb = v.videos.medium?.thumbnail || v.videos.small?.thumbnail || "";
  const best  = v.videos.large || v.videos.medium;

  return {
    id: `pixabay-${v.id}`,
    source: "pixabay",
    width:  best?.width  || 1280,
    height: best?.height || 720,
    duration: v.duration,
    thumbnail: thumb,
    videoFiles: files,
    videographerName: v.user,
    videographerUrl: `https://pixabay.com/users/${encodeURIComponent(v.user)}-${v.user_id}/`,
    pageUrl: v.pageURL,
    tags: v.tags.split(",").map((t) => t.trim()).filter(Boolean),
  };
}

// ─── Shuffle ──────────────────────────────────────────────────────────────────

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const EMPTY = { videos: [] as VideoItem[], total: 0, hasMore: false } as const;

// ─── Source fetchers ──────────────────────────────────────────────────────────

async function _fetchPexelsVideos(
  query: string, page: number, perPage: number, orientation: VideoOrientationFilter,
  minDuration?: number, maxDuration?: number,
) {
  const key = process.env.PEXELS_API_KEY;
  if (!key) return EMPTY;
  const p = new URLSearchParams({ query, page: page.toString(), per_page: perPage.toString() });
  if (orientation && orientation !== "all") p.set("orientation", orientation);
  if (minDuration && minDuration > 0) p.set("min_duration", minDuration.toString());
  if (maxDuration && maxDuration < 300) p.set("max_duration", maxDuration.toString());
  const res = await fetch(
    `https://api.pexels.com/videos/search?${p}`,
    { headers: { Authorization: key }, cache: "no-store", signal: AbortSignal.timeout(8000) },
  );
  if (!res.ok) return EMPTY;
  const data = await res.json();
  const total = (data.total_results as number) || 0;
  return {
    videos: (data.videos as PexelsVideo[]).map(normalizePexelsVideo),
    total,
    hasMore: !!data.next_page,   // trust Pexels pagination directly
  };
}

async function _fetchPexelsPopularVideos(page: number, perPage: number) {
  const key = process.env.PEXELS_API_KEY;
  if (!key) return EMPTY;
  const p = new URLSearchParams({ page: page.toString(), per_page: perPage.toString() });
  const res = await fetch(
    `https://api.pexels.com/videos/popular?${p}`,
    { headers: { Authorization: key }, cache: "no-store", signal: AbortSignal.timeout(8000) },
  );
  if (!res.ok) return EMPTY;
  const data = await res.json();
  return {
    videos: (data.videos as PexelsVideo[]).map(normalizePexelsVideo),
    total: (data.total_results as number) || 0,
    hasMore: !!data.next_page,
  };
}

async function _fetchPixabayVideos(
  query: string, page: number, perPage: number, orientation: VideoOrientationFilter,
) {
  const key = process.env.PIXABAY_API_KEY;
  if (!key) return EMPTY;

  const params = new URLSearchParams({
    key,
    page: page.toString(),
    per_page: perPage.toString(),
    video_type: "film",
    safesearch: "true",
    order: "popular",
  });
  if (query) params.set("q", query);
  if (orientation === "landscape") params.set("min_width", "1280");
  if (orientation === "portrait")  params.set("min_height", "1280");

  const res = await fetch(`https://pixabay.com/api/videos/?${params}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) return EMPTY;
  const data = await res.json();
  const hits = (data.hits as PixabayVideoHit[]) || [];
  const totalHits = (data.totalHits as number) || 0;
  return {
    videos: hits.map(normalizePixabayVideo),
    total: totalHits,
    hasMore: page * perPage < totalHits,
  };
}

// ─── Main resolver ────────────────────────────────────────────────────────────

export async function getVideos(params: {
  query: string;
  page?: number;
  pexelsPage?: number;
  pixabayPage?: number;
  perPage?: number;
  source: VideoSourceFilter;
  orientation: VideoOrientationFilter;
  minDuration?: number;
  maxDuration?: number;
  resolution?: VideoResolutionFilter;
}): Promise<VideoResponse> {
  const { query, source, orientation } = params;
  const perPage     = params.perPage ?? 80;
  const pexelsPage  = params.pexelsPage  ?? params.page ?? 1;
  const pixabayPage = params.pixabayPage ?? params.page ?? 1;
  const minDuration = params.minDuration && params.minDuration > 0   ? params.minDuration : undefined;
  const maxDuration = params.maxDuration && params.maxDuration < 300 ? params.maxDuration : undefined;
  const resolution  = params.resolution && params.resolution !== "all" ? params.resolution : undefined;

  const skip = Promise.resolve(EMPTY);
  const hmp: Partial<Record<VideoSource, boolean>> = { pexels: false, pixabay: false };
  let videos: VideoItem[] = [];
  let totalResults = 0;

  const popular = !query.trim();

  if (source === "pexels") {
    const r = popular
      ? await _fetchPexelsPopularVideos(pexelsPage, perPage)
      : await _fetchPexelsVideos(query, pexelsPage, perPage, orientation, minDuration, maxDuration);
    videos = r.videos; totalResults = r.total; hmp.pexels = r.hasMore;

  } else if (source === "pixabay") {
    const r = await _fetchPixabayVideos(query, pixabayPage, perPage, orientation);
    videos = r.videos; totalResults = r.total; hmp.pixabay = r.hasMore;

  } else {
    const [pR, pbR] = await Promise.allSettled([
      pexelsPage  > 0
        ? (popular ? _fetchPexelsPopularVideos(pexelsPage, perPage) : _fetchPexelsVideos(query, pexelsPage, perPage, orientation, minDuration, maxDuration))
        : skip,
      pixabayPage > 0 ? _fetchPixabayVideos(query, pixabayPage, perPage, orientation) : skip,
    ]);
    const pr  = pR.status  === "fulfilled" ? pR.value  : EMPTY;
    const pbr = pbR.status === "fulfilled" ? pbR.value : EMPTY;
    videos = shuffle([...pr.videos, ...pbr.videos]);
    totalResults = pr.total + pbr.total;
    hmp.pexels  = pexelsPage  > 0 ? pr.hasMore  : false;
    hmp.pixabay = pixabayPage > 0 ? pbr.hasMore : false;
  }

  // Client-side resolution filter (Pexels doesn't support this as a param)
  if (resolution) {
    videos = videos.filter((v) =>
      v.videoFiles.some((f) =>
        resolution === "4k" ? f.quality === "uhd" : f.quality === "uhd" || f.quality === "hd",
      ),
    );
  }

  return {
    videos,
    totalResults,
    hasMore: Object.values(hmp).some(Boolean),
    hasMorePerSource: hmp,
  };
}

// ─── SSR cache ────────────────────────────────────────────────────────────────

export const getCachedInitialVideos = unstable_cache(
  () => getVideos({ query: "", page: 1, perPage: 24, source: "all", orientation: "all" }),
  ["initial-videos"],
  { revalidate: 1800 },
);
