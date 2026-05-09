"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { OrientationFilter, SizeFilter, ColorFilter } from "@/types/wallpaper";

export interface WallpaperFilters {
  orientation: OrientationFilter;
  size: SizeFilter;
  color: ColorFilter;
  color2: ColorFilter;
}

export const DEFAULT_WALLPAPER_FILTERS: WallpaperFilters = {
  orientation: "all",
  size: "all",
  color: "all",
  color2: "all",
};

interface Props {
  open: boolean;
  filters: WallpaperFilters;
  onChange: (f: WallpaperFilters) => void;
  onClose: () => void;
}

const ORIENTATIONS: { value: OrientationFilter; label: string }[] = [
  { value: "all",       label: "Any" },
  { value: "landscape", label: "Horizontal" },
  { value: "portrait",  label: "Vertical" },
  { value: "square",    label: "Square" },
];

const SIZES: { value: SizeFilter; label: string; sub: string }[] = [
  { value: "all",    label: "Any",    sub: "" },
  { value: "large",  label: "Large",  sub: "≥ 2560px" },
  { value: "medium", label: "Medium", sub: "≥ 1920px" },
  { value: "small",  label: "Small",  sub: "≥ 1280px" },
];

const SWATCHES: { value: ColorFilter; hex: string; label: string; light?: boolean }[] = [
  { value: "red",       hex: "#ef4444", label: "Red" },
  { value: "orange",    hex: "#f97316", label: "Orange" },
  { value: "yellow",    hex: "#eab308", label: "Yellow",  light: true },
  { value: "green",     hex: "#22c55e", label: "Green" },
  { value: "turquoise", hex: "#14b8a6", label: "Teal" },
  { value: "blue",      hex: "#3b82f6", label: "Blue" },
  { value: "violet",    hex: "#8b5cf6", label: "Violet" },
  { value: "pink",      hex: "#ec4899", label: "Pink" },
  { value: "brown",     hex: "#92400e", label: "Brown" },
  { value: "black",     hex: "#111111", label: "Black" },
  { value: "gray",      hex: "#94a3b8", label: "Gray" },
  { value: "white",     hex: "#f1f5f9", label: "White",  light: true },
];

function colorToHex(c: ColorFilter): string | null {
  if (!c || c === "all") return null;
  if (c.startsWith("#")) return c;
  return SWATCHES.find((s) => s.value === c)?.hex ?? null;
}

export default function WallpaperFilterPanel({ open, filters, onChange, onClose }: Props) {
  const [activeSlot, setActiveSlot] = useState<0 | 1>(0);
  const [hexInput,   setHexInput]   = useState("");
  const [hexPreview, setHexPreview] = useState("");

  // Refs so callbacks always read the latest values without stale closures
  const colorPickerRef = useRef<HTMLInputElement>(null);
  const activeSlotRef  = useRef<0 | 1>(0);
  const filtersRef     = useRef(filters);
  const isTypingRef    = useRef(false); // prevents useEffect from overriding user typing

  useEffect(() => { activeSlotRef.current = activeSlot; }, [activeSlot]);
  useEffect(() => { filtersRef.current = filters; },      [filters]);

  // Sync hex display when slot/filters change externally (swatch click, clear, etc.)
  useEffect(() => {
    if (isTypingRef.current) return;
    const colorVal = activeSlot === 0 ? filters.color : filters.color2;
    if (colorVal && colorVal !== "all" && colorVal.startsWith("#")) {
      setHexInput(colorVal);
      setHexPreview(colorVal);
    } else {
      setHexInput("");
      setHexPreview("");
    }
  }, [activeSlot, filters.color, filters.color2]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const set = <K extends keyof WallpaperFilters>(key: K, value: WallpaperFilters[K]) =>
    onChange({ ...filters, [key]: value });

  const activeCount = [
    filters.orientation !== "all" ? 1 : 0,
    filters.size !== "all" ? 1 : 0,
    filters.color !== "all" || filters.color2 !== "all" ? 1 : 0,
  ].reduce((a, b) => a + b, 0);

  const clearAll = () => {
    setHexInput(""); setHexPreview(""); setActiveSlot(0);
    onChange(DEFAULT_WALLPAPER_FILTERS);
  };

  const setSlotColor = (colorVal: ColorFilter) => {
    const isHex = colorVal.startsWith("#");
    if (!isHex) { setHexInput(""); setHexPreview(""); }
    const cur = filtersRef.current;
    if (activeSlotRef.current === 0) {
      onChange({ ...cur, color: colorVal });
      if (cur.color2 === "all") { setActiveSlot(1); activeSlotRef.current = 1; }
    } else {
      onChange({ ...cur, color2: colorVal });
    }
  };

  const clearSlot = (idx: 0 | 1) => {
    setHexInput(""); setHexPreview("");
    const cur = filtersRef.current;
    if (idx === 0) onChange({ ...cur, color: "all" });
    else           onChange({ ...cur, color2: "all" });
    setActiveSlot(idx); activeSlotRef.current = idx;
  };

  // Open native picker — uses real DOM input so the popup appears near the element
  const openPickerForSlot = (idx: 0 | 1) => {
    setActiveSlot(idx);
    activeSlotRef.current = idx;
    const currentHex = idx === 0
      ? colorToHex(filtersRef.current.color)
      : colorToHex(filtersRef.current.color2);
    if (colorPickerRef.current) {
      colorPickerRef.current.value = currentHex || "#3b82f6";
      colorPickerRef.current.click();
    }
  };

  // Handles both `input` (live drag) and `change` (close) from the native picker
  const handleColorPickerEvent = (e: React.SyntheticEvent<HTMLInputElement>) => {
    const val = (e.target as HTMLInputElement).value;
    const idx = activeSlotRef.current;
    const cur = filtersRef.current;
    setHexInput(val);
    setHexPreview(val);
    if (idx === 0) {
      const updated = { ...cur, color: val };
      onChange(updated);
      filtersRef.current = updated;
      if (cur.color2 === "all") { setActiveSlot(1); activeSlotRef.current = 1; }
    } else {
      const updated = { ...cur, color2: val };
      onChange(updated);
      filtersRef.current = updated;
    }
  };

  // Handles manual text typing — guard prevents useEffect from overriding input
  const handleHexInput = (raw: string) => {
    isTypingRef.current = true;
    setHexInput(raw);
    const clean = raw.startsWith("#") ? raw : `#${raw}`;
    const valid = /^#[0-9a-fA-F]{6}$/.test(clean);
    if (valid) {
      setHexPreview(clean);
      const cur = filtersRef.current;
      const idx = activeSlotRef.current;
      if (idx === 0) onChange({ ...cur, color: clean });
      else           onChange({ ...cur, color2: clean });
    } else if (!raw) {
      setHexPreview("");
    }
    setTimeout(() => { isTypingRef.current = false; }, 100);
  };

  const slot0Hex = colorToHex(filters.color);
  const slot1Hex = colorToHex(filters.color2);
  const currentSlotHex = activeSlot === 0 ? slot0Hex : slot1Hex;
  const colorPresent = !!(hexPreview || currentSlotHex);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="panel"
          initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }}
          transition={{ type: "spring", stiffness: 340, damping: 34 }}
          className="fixed top-[60px] left-0 bottom-0 z-40 w-[300px] bg-white dark:bg-[#161616] border-r border-gray-100 dark:border-white/8 shadow-2xl flex flex-col overflow-hidden"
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

          {/* ── Body — only this div scrolls ── */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden">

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
                      <OrientationIcon type={o.value} active={active} />
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </FilterSection>

            {/* ── Size ── */}
            <FilterSection title="Size">
              <div className="flex flex-col gap-2">
                {SIZES.map((s) => {
                  const active = filters.size === s.value;
                  return (
                    <button
                      key={s.value}
                      onClick={() => set("size", s.value)}
                      className={`cursor-pointer flex items-center justify-between px-4 py-2.5 rounded-xl border text-sm font-medium transition-all select-none ${
                        active
                          ? "bg-gray-900 dark:bg-white border-gray-900 dark:border-white text-white dark:text-gray-900 shadow-sm"
                          : "border-gray-200 dark:border-white/15 text-gray-700 dark:text-gray-300 hover:border-gray-400 dark:hover:border-white/40 hover:bg-gray-50 dark:hover:bg-white/5"
                      }`}
                    >
                      <span>{s.label}</span>
                      {s.sub && (
                        <span className={`text-xs font-normal ${active ? "text-white/60 dark:text-gray-900/60" : "text-gray-400 dark:text-gray-500"}`}>
                          {s.sub}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </FilterSection>

            {/* ── Color ── */}
            <FilterSection title="Color">

              {/* Color slot cards */}
              <div className="flex gap-3 mb-4">
                {([0, 1] as const).map((idx) => {
                  const hex      = idx === 0 ? slot0Hex : slot1Hex;
                  const isEmpty  = !hex;
                  const isActive = activeSlot === idx;
                  return (
                    <div key={idx} className="flex-1 flex flex-col gap-1.5">
                      <div className="flex items-center justify-between h-5">
                        <span className={`text-[11px] font-bold uppercase tracking-widest transition-colors ${isActive ? "text-primary" : "text-gray-400 dark:text-gray-500"}`}>
                          Color {idx + 1}
                        </span>
                        {!isEmpty && (
                          <button
                            onClick={() => clearSlot(idx)}
                            className="cursor-pointer text-gray-400 hover:text-red-500 transition-colors"
                            title="Remove color"
                          >
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                            </svg>
                          </button>
                        )}
                      </div>

                      <button
                        onClick={() => openPickerForSlot(idx)}
                        title={isEmpty ? `Pick color ${idx + 1}` : `Change ${hex}`}
                        className={`cursor-pointer relative w-full rounded-2xl overflow-hidden transition-all group ${
                          isActive
                            ? "ring-2 ring-primary ring-offset-2 dark:ring-offset-[#161616]"
                            : "hover:ring-2 hover:ring-gray-300 dark:hover:ring-white/20 hover:ring-offset-2 dark:hover:ring-offset-[#161616]"
                        }`}
                        style={!isEmpty ? { backgroundColor: hex, height: 72 } : { height: 72 }}
                      >
                        {isEmpty ? (
                          <div className="h-full flex flex-col items-center justify-center gap-1.5 bg-gray-50 dark:bg-white/5 border-2 border-dashed border-gray-200 dark:border-white/15 rounded-2xl group-hover:border-primary/50 group-hover:bg-primary/5 transition-all">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-gray-300 dark:text-gray-600 group-hover:text-primary/60 transition-colors">
                              <path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8Z"/>
                            </svg>
                            <span className="text-[10px] font-semibold text-gray-400 dark:text-gray-500 group-hover:text-primary/70 transition-colors select-none">
                              {idx === 0 ? "Pick Color" : "Add Color"}
                            </span>
                          </div>
                        ) : (
                          <>
                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
                              <span
                                className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg select-none"
                                style={{ background: "rgba(0,0,0,0.40)", color: "#fff", letterSpacing: "0.04em" }}
                              >
                                {hex!.toUpperCase()}
                              </span>
                            </div>
                            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity" style={{ background: "rgba(0,0,0,0.25)" }}>
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                              </svg>
                            </div>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Gradient preview — when both slots filled */}
              {slot0Hex && slot1Hex && (
                <div className="mb-4">
                  <div
                    className="h-7 w-full rounded-xl shadow-inner border border-black/5 dark:border-white/10"
                    style={{ background: `linear-gradient(to right, ${slot0Hex}, ${slot1Hex})` }}
                  />
                  <p className="text-[10px] text-gray-400 text-center mt-1.5 font-medium tracking-wide">
                    Combination preview
                  </p>
                </div>
              )}

              {/* Quick-pick swatches */}
              <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-400 mb-2">Quick Pick</p>
              <div className="grid grid-cols-7 gap-1.5 mb-4">
                <button
                  onClick={() => { clearSlot(0); clearSlot(1); }}
                  title="Any color"
                  className={`cursor-pointer w-full aspect-square rounded-full border-2 transition-all hover:scale-110 flex items-center justify-center ${
                    filters.color === "all" && filters.color2 === "all"
                      ? "border-gray-800 dark:border-white scale-110"
                      : "border-transparent"
                  }`}
                  style={{ background: "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)" }}
                >
                  {filters.color === "all" && filters.color2 === "all" && (
                    <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12"/>
                    </svg>
                  )}
                </button>
                {SWATCHES.map((c) => {
                  const inSlot0 = filters.color  === c.value || (filters.color.startsWith("#")  && filters.color.toLowerCase()  === c.hex.toLowerCase());
                  const inSlot1 = filters.color2 === c.value || (filters.color2.startsWith("#") && filters.color2.toLowerCase() === c.hex.toLowerCase());
                  const anyActive = inSlot0 || inSlot1;
                  return (
                    <button
                      key={c.value}
                      onClick={() => setSlotColor(c.value)}
                      title={c.label}
                      className={`cursor-pointer relative w-full aspect-square rounded-full border-2 transition-all hover:scale-110 flex items-center justify-center ${
                        anyActive ? "border-gray-800 dark:border-white scale-110 shadow-md" : "border-transparent hover:border-gray-300 dark:hover:border-white/40"
                      }`}
                      style={{ backgroundColor: c.hex }}
                    >
                      {inSlot0 && !inSlot1 && (
                        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke={c.light ? "#111" : "white"} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12"/>
                        </svg>
                      )}
                      {inSlot1 && !inSlot0 && (
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.light ? "#111" : "white" }} />
                      )}
                      {inSlot0 && inSlot1 && (
                        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke={c.light ? "#111" : "white"} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12"/>
                        </svg>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Hex entry */}
              <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-400 mb-2">Enter Hex</p>

              {/*
                Wrapper with position:relative so the hidden <input type="color"> sits
                physically here in the DOM — the browser uses its bounding rect to decide
                where to pop open the native color-picker dialog.
              */}
              <div className="relative">
                {/* Real color input — invisible, placed at the top of this section so
                    the picker popup opens near/above the hex input, not at the top of the page */}
                <input
                  ref={colorPickerRef}
                  type="color"
                  tabIndex={-1}
                  aria-hidden="true"
                  className="absolute left-1/2 -translate-x-1/2 top-0 opacity-0 w-px h-px border-0 p-0 pointer-events-none"
                  onChange={handleColorPickerEvent}
                  onInput={handleColorPickerEvent}
                />

                {/* Color preview block — click opens picker */}
                <button
                  onClick={() => openPickerForSlot(activeSlot)}
                  title="Open color picker"
                  className="cursor-pointer w-full h-14 rounded-xl border-2 border-dashed border-gray-200 dark:border-white/15 mb-2 overflow-hidden flex items-center justify-center gap-3 transition-all hover:border-primary/60 group"
                  style={
                    colorPresent
                      ? { backgroundColor: hexPreview || currentSlotHex!, borderStyle: "solid" }
                      : {}
                  }
                >
                  {!colorPresent ? (
                    <>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-gray-300 dark:text-gray-600 group-hover:text-primary/50 transition-colors">
                        <path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8Z"/>
                      </svg>
                      <span className="text-xs text-gray-400 dark:text-gray-500 group-hover:text-primary/60 transition-colors select-none">
                        Click to open color picker
                      </span>
                    </>
                  ) : (
                    <span
                      className="text-sm font-mono font-bold px-3 py-1 rounded-lg select-none"
                      style={{ background: "rgba(0,0,0,0.38)", color: "#fff", letterSpacing: "0.05em" }}
                    >
                      {(hexPreview || currentSlotHex!).toUpperCase()}
                    </span>
                  )}
                </button>

                {/* Hex text input */}
                <div className="flex items-center w-full border border-gray-200 dark:border-white/15 rounded-xl px-3 py-2.5 bg-gray-50 dark:bg-white/5 focus-within:border-primary transition-all mb-3">
                  <span className="text-gray-400 text-sm font-mono mr-0.5 flex-shrink-0">#</span>
                  <input
                    type="text"
                    placeholder={activeSlot === 0 ? "3b82f6" : "22c55e"}
                    value={hexInput.replace(/^#/, "")}
                    onChange={(e) => handleHexInput(`#${e.target.value.replace(/^#/, "")}`)}
                    maxLength={6}
                    className="flex-1 min-w-0 text-sm bg-transparent outline-none text-gray-700 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-600 font-mono"
                  />
                  {hexInput.length >= 7 && (
                    <button
                      onClick={() => openPickerForSlot(activeSlot)}
                      className="cursor-pointer ml-1 flex-shrink-0 text-gray-400 hover:text-primary transition-colors"
                      title="Open picker"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8Z"/>
                      </svg>
                    </button>
                  )}
                </div>
              </div>

              {/* Active slot hint */}
              <div className="flex items-center gap-2 py-2 px-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/8">
                <div className="w-2 h-2 rounded-full bg-primary flex-shrink-0 animate-pulse" />
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-snug">
                  Editing <span className="font-bold text-gray-800 dark:text-gray-200">Color {activeSlot + 1}</span>
                  {" — "}tap a card or swatch
                </p>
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

// ── FilterSection ─────────────────────────────────────────────────────────────

function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div className="border-b border-gray-100 dark:border-white/5">
      <button
        onClick={() => setCollapsed((v) => !v)}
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

// ── Icons ─────────────────────────────────────────────────────────────────────

function OrientationIcon({ type, active }: { type: OrientationFilter; active: boolean }) {
  const cls = `flex-shrink-0 transition-colors ${active ? "text-white dark:text-gray-900" : "text-gray-400"}`;
  if (type === "all") return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
      <circle cx="12" cy="12" r="9" />
    </svg>
  );
  if (type === "landscape") return (
    <svg width="16" height="11" viewBox="0 0 24 17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={cls}>
      <rect x="1" y="1" width="22" height="15" rx="2.5" />
    </svg>
  );
  if (type === "portrait") return (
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
