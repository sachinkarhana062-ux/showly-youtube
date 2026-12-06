"use client";

import React from "react";
import { ArrowUpDown, Hash, Repeat, SlidersHorizontal, Sparkles, Star } from "lucide-react";

export type RatingPreset = "all" | "favorites" | "good" | "low" | "unrated" | "custom";

export type VaultSortBy = "last_watched" | "highest_rated" | "most_watched" | "most_notes";

export interface VaultFilterState {
  ratingPreset: RatingPreset;
  ratingMin: number;
  ratingMax: number;
  selectedCategories: string[];
  evolvedOnly: boolean;
  watchedMultipleOnly: boolean;
  sortBy: VaultSortBy;
}

interface CategoryOption {
  slug: string;
  label: string;
  count: number;
}

interface VaultFiltersProps {
  filters: VaultFilterState;
  availableCategories: CategoryOption[];
  onChange: (next: VaultFilterState) => void;
}

const PRESETS: { id: RatingPreset; label: string; min?: number; max?: number }[] = [
  { id: "all", label: "All", min: 0, max: 10 },
  { id: "favorites", label: "9–10 Favorites", min: 9, max: 10 },
  { id: "good", label: "7–8 Good", min: 7, max: 8 },
  { id: "low", label: "0–6 Low", min: 0, max: 6 },
  { id: "unrated", label: "Unrated" },
];

export function VaultFilters({
  filters,
  availableCategories,
  onChange,
}: VaultFiltersProps) {
  const handlePresetClick = (preset: (typeof PRESETS)[number]) => {
    onChange({
      ...filters,
      ratingPreset: preset.id,
      ratingMin: preset.min ?? 0,
      ratingMax: preset.max ?? 10,
    });
  };

  const handleMinSlider = (val: number) => {
    const clamped = Math.min(val, filters.ratingMax);
    onChange({
      ...filters,
      ratingPreset: clamped === 0 && filters.ratingMax === 10 ? "all" : "custom",
      ratingMin: clamped,
    });
  };

  const handleMaxSlider = (val: number) => {
    const clamped = Math.max(val, filters.ratingMin);
    onChange({
      ...filters,
      ratingPreset: filters.ratingMin === 0 && clamped === 10 ? "all" : "custom",
      ratingMax: clamped,
    });
  };

  const toggleCategory = (slug: string) => {
    const exists = filters.selectedCategories.includes(slug);
    const next = exists
      ? filters.selectedCategories.filter((s) => s !== slug)
      : [...filters.selectedCategories, slug];
    onChange({ ...filters, selectedCategories: next });
  };

  const leftPct = (filters.ratingMin / 10) * 100;
  const rightPct = 100 - (filters.ratingMax / 10) * 100;

  return (
    <div className="space-y-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/55 p-3.5">
      {/* 0–10 Rating Presets + Dual Range Slider */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
            <Star className="h-3.5 w-3.5 text-amber-400" />
            <span>Personal Rating</span>
          </div>
          <span className="font-mono text-[11px] text-zinc-400">
            {filters.ratingPreset === "unrated"
              ? "Unrated only"
              : `${filters.ratingMin} – ${filters.ratingMax} / 10`}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => {
            const active = filters.ratingPreset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePresetClick(p)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                    : "border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Dual-Range Slider (0 to 10) */}
        <div className="px-1 pt-1">
          <div className="relative flex h-5 items-center">
            <div className="h-1.5 w-full rounded-full bg-zinc-800" />
            {filters.ratingPreset !== "unrated" && (
              <div
                className="absolute h-1.5 rounded-full bg-amber-400"
                style={{ left: `${leftPct}%`, right: `${rightPct}%` }}
              />
            )}
            <input
              type="range"
              min={0}
              max={10}
              step={1}
              value={filters.ratingMin}
              onChange={(e) => handleMinSlider(Number(e.target.value))}
              aria-label="Minimum rating"
              className="pointer-events-none absolute inset-0 h-5 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-zinc-950 [&::-webkit-slider-thumb]:bg-amber-400 [&::-webkit-slider-thumb]:shadow"
            />
            <input
              type="range"
              min={0}
              max={10}
              step={1}
              value={filters.ratingMax}
              onChange={(e) => handleMaxSlider(Number(e.target.value))}
              aria-label="Maximum rating"
              className="pointer-events-none absolute inset-0 h-5 w-full appearance-none bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-zinc-950 [&::-webkit-slider-thumb]:bg-amber-300 [&::-webkit-slider-thumb]:shadow"
            />
          </div>
        </div>
      </div>

      {/* Category Tag Multi-Select Chips */}
      {availableCategories.length > 0 && (
        <div className="space-y-1.5 border-t border-zinc-800/80 pt-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
              <SlidersHorizontal className="h-3.5 w-3.5 text-purple-400" />
              <span>My Category Tags</span>
            </div>
            {filters.selectedCategories.length > 0 && (
              <button
                type="button"
                onClick={() => onChange({ ...filters, selectedCategories: [] })}
                className="text-[11px] font-medium text-purple-400 hover:text-purple-300"
              >
                Clear ({filters.selectedCategories.length})
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {availableCategories.map((cat) => {
              const selected = filters.selectedCategories.includes(cat.slug);
              return (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => toggleCategory(cat.slug)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    selected
                      ? "border-purple-500/70 bg-purple-500/20 text-purple-200"
                      : "border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                  }`}
                >
                  <Hash className="h-2.5 w-2.5" />
                  <span>{cat.label}</span>
                  <span className="text-[10px] opacity-60">({cat.count})</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Evolution Toggle, Watch Frequency & Sort */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={filters.evolvedOnly}
            onClick={() =>
              onChange({ ...filters, evolvedOnly: !filters.evolvedOnly })
            }
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
              filters.evolvedOnly
                ? "border-violet-500/60 bg-violet-500/20 text-violet-200"
                : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
            }`}
          >
            <Sparkles className="h-3 w-3" />
            <span>Thoughts Evolved (2+ notes)</span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={filters.watchedMultipleOnly}
            onClick={() =>
              onChange({
                ...filters,
                watchedMultipleOnly: !filters.watchedMultipleOnly,
              })
            }
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
              filters.watchedMultipleOnly
                ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-200"
                : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
            }`}
          >
            <Repeat className="h-3 w-3" />
            <span>Watched 2+ times</span>
          </button>
        </div>

        <label className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
          <ArrowUpDown className="h-3.5 w-3.5" />
          <select
            value={filters.sortBy}
            onChange={(e) =>
              onChange({ ...filters, sortBy: e.target.value as VaultSortBy })
            }
            aria-label="Sort Vault memories"
            className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-xs font-medium text-zinc-200 focus:border-purple-500/70 focus:outline-none"
          >
            <option value="last_watched">Last Watched</option>
            <option value="highest_rated">Highest Rated</option>
            <option value="most_watched">Most Watched</option>
            <option value="most_notes">Most Notes</option>
          </select>
        </label>
      </div>
    </div>
  );
}
