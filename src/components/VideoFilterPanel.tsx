"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { VideoOrientationFilter, VideoResolutionFilter } from "@/types/video";

export interface VideoFilters {
  orientation: VideoOrientationFilter;
  minDuration: number;
  maxDuration: number;
  resolution: VideoResolutionFilter;
}

export const DEFAULT_VIDEO_FILTERS: VideoFilters = {
  orientation: "all",
  minDuration: 0,
  maxDuration: 300,
  resolution: "all",
};

const DURATION_MAX = 300;

function formatDuration(s: number): string {
  if (s <= 0) return "Any";
  if (s >= DURATION_MAX) return "5m+";
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r > 0 ? `${m}m ${r}s` : `${m}m`;
}

type OrientationOption = { value: VideoOrientationFilter; label: string };
const ORIENTATIONS: OrientationOption[] = [
  { value: "all",       label: "Any"       },
  { value: "landscape", label: "Landscape" },
  { value: "portrait",  label: "Portrait"  },
  { value: "square",    label: "Square"    },
];

type ResolutionOption = { value: VideoResolutionFilter; label: string; sub: string };
const RESOLUTIONS: ResolutionOption[] = [
  { value: "all", label: "Any",   sub: ""         },
  { value: "hd",  label: "1080p", sub: "Full HD"  },
  { value: "4k",  label: "4K",    sub: "Ultra HD" },
];

// ── Icons ─────────────────────────────────────────────────────────────────────

function OrientationIcon({ value, active }: { value: VideoOrientationFilter; active: boolean }) {
  const cls = `flex-shrink-0 transition-colors ${active ? "text-white dark:text-gray-900" : "text-gray-400"}`;
  if (value === "all") return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
      <circle cx="12" cy="12" r="9" />
    </svg>
  );
  if (value === "landscape") return (
    <svg width="16" height="11" viewBox="0 0 24 17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
      <rect x="1" y="1" width="22" height="15" rx="2.5" />
    </svg>
  );
  if (value === "portrait") return (
    <svg width="11" height="15" viewBox="0 0 17 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
      <rect x="1" y="1" width="15" height="22" rx="2.5" />
    </svg>
  );
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
      <rect x="2" y="2" width="20" height="20" rx="2.5" />
    </svg>
  );
}

// ── FilterSection ─────────────────────────────────────────────────────────────

function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div className="border-b border-gray-100 dark:border-white/5">
      <button
        onClick={() => setCollapsed((c) => !c)}
        className="cursor-pointer w-full flex items-center justify-between px-5 py-4 hover:bg-gray-50 dark:hover:bg-white/3 transition-colors"
      >
        <span className="text-base font-bold text-gray-900 dark:text-white tracking-tight">{title}</span>
        <svg
          width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
          className={`text-gray-400 transition-transform duration-200 ${collapsed ? "rotate-180" : ""}`}
        >
          <polyline points="18 15 12 9 6 15" />
        </svg>
      </button>
      {!collapsed && <div className="px-5 pb-5">{children}</div>}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface Props {
  open: boolean;
  filters: VideoFilters;
  onChange: (f: VideoFilters) => void;
  onClose: () => void;
}

export default function VideoFilterPanel({ open, filters, onChange, onClose }: Props) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const set = <K extends keyof VideoFilters>(key: K, value: VideoFilters[K]) =>
    onChange({ ...filters, [key]: value });

  const activeCount = [
    filters.orientation !== "all" ? 1 : 0,
    filters.resolution !== "all" ? 1 : 0,
    filters.minDuration > 0 || filters.maxDuration < DURATION_MAX ? 1 : 0,
  ].reduce((a, b) => a + b, 0);

  const clearAll = () => onChange({ ...DEFAULT_VIDEO_FILTERS });

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="panel"
          initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }}
          transition={{ type: "spring", stiffness: 340, damping: 34 }}
          className="fixed top-[60px] left-0 bottom-0 z-40 w-[300px] flex flex-col bg-white dark:bg-[#161616] border-r border-gray-100 dark:border-white/8 shadow-2xl"
        >
          {/* ── Header ── */}
          <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-gray-100 dark:border-white/8">
            <div className="flex items-center gap-2.5">
              <span className="text-lg font-bold text-gray-900 dark:text-white tracking-tight">Filters</span>
              {activeCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-primary text-white text-xs font-bold">
                  {activeCount}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              {activeCount > 0 && (
                <button
                  onClick={clearAll}
                  className="cursor-pointer text-xs font-medium text-gray-400 hover:text-red-500 dark:hover:text-red-400 transition-colors px-2.5 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-500/10"
                >
                  Clear all
                </button>
              )}
              <button
                onClick={onClose}
                className="cursor-pointer p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-white/10 text-gray-400 hover:text-gray-600 dark:hover:text-white transition-colors"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </div>

          {/* ── Body ── */}
          <div className="flex-1 overflow-y-auto">

            {/* ── Orientation ── */}
            <FilterSection title="Orientation">
              <div className="flex flex-wrap gap-2">
                {ORIENTATIONS.map((o) => {
                  const active = filters.orientation === o.value;
                  return (
                    <button
                      key={o.value}
                      onClick={() => set("orientation", o.value)}
                      className={`cursor-pointer flex items-center gap-2 pl-2.5 pr-3.5 py-2 rounded-full border text-sm font-medium transition-all select-none ${
                        active
                          ? "bg-gray-900 dark:bg-white border-gray-900 dark:border-white text-white dark:text-gray-900 shadow-sm"
                          : "border-gray-200 dark:border-white/15 text-gray-600 dark:text-gray-300 hover:border-gray-400 dark:hover:border-white/40 hover:bg-gray-50 dark:hover:bg-white/5"
                      }`}
                    >
                      <OrientationIcon value={o.value} active={active} />
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </FilterSection>

            {/* ── Duration ── */}
            <FilterSection title="Duration">
              <DualRangeSlider
                min={filters.minDuration}
                max={filters.maxDuration}
                rangeMin={0}
                rangeMax={DURATION_MAX}
                step={5}
                onMinChange={(v) => set("minDuration", v)}
                onMaxChange={(v) => set("maxDuration", v)}
              />
            </FilterSection>

            {/* ── Resolution ── */}
            <FilterSection title="Resolution">
              <div className="flex flex-col gap-2">
                {RESOLUTIONS.map((r) => {
                  const active = filters.resolution === r.value;
                  return (
                    <button
                      key={r.value}
                      onClick={() => set("resolution", r.value)}
                      className={`cursor-pointer flex items-center justify-between px-4 py-2.5 rounded-xl border text-sm font-medium transition-all select-none ${
                        active
                          ? "bg-gray-900 dark:bg-white border-gray-900 dark:border-white text-white dark:text-gray-900 shadow-sm"
                          : "border-gray-200 dark:border-white/15 text-gray-700 dark:text-gray-300 hover:border-gray-400 dark:hover:border-white/40 hover:bg-gray-50 dark:hover:bg-white/5"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        {r.value !== "all" && (
                          <span className={`text-[9px] font-black border rounded px-1 py-0.5 leading-tight ${
                            active ? "border-current opacity-70" : "border-current opacity-50"
                          }`}>
                            {r.label}
                          </span>
                        )}
                        {r.value === "all" ? r.label : r.sub}
                      </span>
                      {active && (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </button>
                  );
                })}
              </div>
            </FilterSection>

          </div>

          {/* ── Footer ── */}
          <div className="px-5 py-4 border-t border-gray-100 dark:border-white/8">
            <button
              onClick={onClose}
              className="cursor-pointer w-full py-3 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 font-bold text-sm hover:opacity-90 active:scale-[0.98] transition-all"
            >
              Show Results
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ── Dual Range Slider ─────────────────────────────────────────────────────────

function DualRangeSlider({
  min, max, rangeMin, rangeMax, step,
  onMinChange, onMaxChange,
}: {
  min: number; max: number;
  rangeMin: number; rangeMax: number; step: number;
  onMinChange: (v: number) => void;
  onMaxChange: (v: number) => void;
}) {
  const range  = rangeMax - rangeMin;
  const minPct = ((min - rangeMin) / range) * 100;
  const maxPct = ((max - rangeMin) / range) * 100;

  return (
    <div>
      <div className="relative h-6 mx-1 mb-4">
        <div className="absolute top-1/2 -translate-y-1/2 w-full h-[3px] bg-gray-200 dark:bg-white/10 rounded-full" />
        <div
          className="absolute top-1/2 -translate-y-1/2 h-[3px] bg-gray-900 dark:bg-white rounded-full"
          style={{ left: `${minPct}%`, right: `${100 - maxPct}%` }}
        />
        <div
          className="absolute top-1/2 w-4 h-4 -translate-y-1/2 -translate-x-1/2 bg-white border-2 border-gray-900 dark:border-white rounded-full shadow-md pointer-events-none"
          style={{ left: `${minPct}%`, zIndex: 10 }}
        />
        <div
          className="absolute top-1/2 w-4 h-4 -translate-y-1/2 -translate-x-1/2 bg-white border-2 border-gray-900 dark:border-white rounded-full shadow-md pointer-events-none"
          style={{ left: `${maxPct}%`, zIndex: 10 }}
        />
        <input
          type="range" min={rangeMin} max={rangeMax} step={step} value={min}
          onChange={(e) => { const v = Number(e.target.value); if (v < max) onMinChange(v); }}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          style={{ zIndex: min > rangeMax - step ? 12 : 11 }}
        />
        <input
          type="range" min={rangeMin} max={rangeMax} step={step} value={max}
          onChange={(e) => { const v = Number(e.target.value); if (v > min) onMaxChange(v); }}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          style={{ zIndex: 12 }}
        />
      </div>

      <div className="flex gap-3">
        <div className="flex-1 text-center border border-gray-200 dark:border-white/10 rounded-xl py-3 bg-gray-50 dark:bg-white/5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">Min</p>
          <p className="text-sm font-bold text-gray-800 dark:text-gray-100">
            {min === 0 ? "Any" : formatDuration(min)}
          </p>
        </div>
        <div className="flex-1 text-center border border-gray-200 dark:border-white/10 rounded-xl py-3 bg-gray-50 dark:bg-white/5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1">Max</p>
          <p className="text-sm font-bold text-gray-800 dark:text-gray-100">
            {max >= DURATION_MAX ? "Any" : formatDuration(max)}
          </p>
        </div>
      </div>
    </div>
  );
}
