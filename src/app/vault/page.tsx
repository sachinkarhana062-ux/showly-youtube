"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Fuse, { type FuseResultMatch } from "fuse.js";
import {
  Archive,
  Download,
  FileJson,
  FileText,
  FileUp,
  Hash,
  LogIn,
  MessageSquareText,
  Search,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { TakeoutImportModal } from "@/components/TakeoutImportModal";
import { VaultDetailModal } from "@/components/VaultDetailModal";
import { VaultFilters, type VaultFilterState } from "@/components/VaultFilters";
import { addVideoNote } from "@/lib/firestore";
import { fetchUserVaultEntries, getEntryLatestActivityMs } from "@/lib/vault";
import { downloadVaultBackup } from "@/lib/vaultExport";
import type { NoteVisibility, VaultVideoEntry } from "@/types";

const DEFAULT_FILTERS: VaultFilterState = {
  ratingPreset: "all",
  ratingMin: 0,
  ratingMax: 10,
  selectedCategories: [],
  evolvedOnly: false,
  watchedMultipleOnly: false,
  sortBy: "last_watched",
};

function renderHighlightedSnippet(
  text: string,
  indices: readonly [number, number][]
): React.ReactNode {
  if (!indices || indices.length === 0) {
    return text.length > 160 ? `${text.slice(0, 160)}…` : text;
  }

  // Determine compact window around the first match
  const firstStart = indices[0][0];
  const windowStart = Math.max(0, firstStart - 40);
  const windowEnd = Math.min(text.length, windowStart + 180);
  const slice = text.slice(windowStart, windowEnd);

  const adjusted = indices
    .map(([s, e]) => [s - windowStart, e - windowStart] as [number, number])
    .filter(([s, e]) => e >= 0 && s < slice.length)
    .map(([s, e]) => [Math.max(0, s), Math.min(slice.length - 1, e)] as [number, number]);

  const parts: React.ReactNode[] = [];
  if (windowStart > 0) parts.push("…");

  let cursor = 0;
  adjusted.forEach(([start, end], idx) => {
    if (start > cursor) {
      parts.push(slice.slice(cursor, start));
    }
    if (end >= start) {
      parts.push(
        <mark
          key={`${idx}_${start}`}
          className="rounded bg-amber-400/25 px-0.5 text-amber-200"
        >
          {slice.slice(start, end + 1)}
        </mark>
      );
      cursor = end + 1;
    }
  });

  if (cursor < slice.length) {
    parts.push(slice.slice(cursor));
  }
  if (windowEnd < text.length) parts.push("…");

  return parts;
}

const vaultMemoryCache = new Map<string, VaultVideoEntry[]>();

export default function VaultPage() {
  const { user, loading: authLoading, isConfigured, signInWithGoogle } = useAuth();

  const [entries, setEntries] = useState<VaultVideoEntry[]>(() =>
    user ? vaultMemoryCache.get(user.uid) || [] : []
  );
  const [loadedUid, setLoadedUid] = useState<string | null>(() =>
    user && vaultMemoryCache.has(user.uid) ? user.uid : null
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [filters, setFilters] = useState<VaultFilterState>(DEFAULT_FILTERS);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const loadingVault = Boolean(
    user && loadedUid !== user.uid && !vaultMemoryCache.has(user.uid)
  );

  // Debounce search input for smooth Fuse.js filtering
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 150);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Fetch user's personal Vault entries strictly scoped to user.uid
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const uid = user.uid;

    fetchUserVaultEntries(uid)
      .then((list) => {
        if (cancelled) return;
        vaultMemoryCache.set(uid, list);
        setEntries(list);
        setLoadError(null);
      })
      .catch((err) => {
        if (!cancelled && !vaultMemoryCache.has(uid)) {
          setLoadError(
            err instanceof Error ? err.message : "Failed to load your Memory Vault."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadedUid(uid);
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const activeEntries = useMemo(() => {
    if (!user) return [];
    if (loadedUid === user.uid) return entries;
    return vaultMemoryCache.get(user.uid) || entries;
  }, [user, loadedUid, entries]);

  const availableCategories = useMemo(() => {
    const map = new Map<string, { slug: string; label: string; count: number }>();
    for (const entry of activeEntries) {
      for (const tag of entry.tags) {
        const existing = map.get(tag.categorySlug);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(tag.categorySlug, {
            slug: tag.categorySlug,
            label: tag.categoryLabel,
            count: 1,
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [activeEntries]);

  const fuse = useMemo(
    () =>
      new Fuse(activeEntries, {
        keys: [
          { name: "title", weight: 2 },
          { name: "notes.content", weight: 1.8 },
          { name: "tags.categoryLabel", weight: 1.2 },
          { name: "tags.shortNote", weight: 1.4 },
        ],
        includeMatches: true,
        threshold: 0.35,
        ignoreLocation: true,
        minMatchCharLength: 2,
      }),
    [activeEntries]
  );

  const results = useMemo(() => {
    const noteMatchMap = new Map<string, FuseResultMatch>();
    let baseList: VaultVideoEntry[] = activeEntries;

    if (debouncedQuery.length >= 2) {
      const hits = fuse.search(debouncedQuery);
      baseList = hits.map((hit) => {
        const noteMatch = hit.matches?.find((m) => m.key === "notes.content");
        if (noteMatch) {
          noteMatchMap.set(hit.item.videoId, noteMatch);
        }
        return hit.item;
      });
    } else if (debouncedQuery.length === 1) {
      const q = debouncedQuery.toLowerCase();
      baseList = activeEntries.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.notes.some((n) => n.content.toLowerCase().includes(q)) ||
          e.tags.some(
            (t) =>
              t.categoryLabel.toLowerCase().includes(q) ||
              t.shortNote.toLowerCase().includes(q)
          )
      );
    }

    const filtered = baseList.filter((entry) => {
      if (filters.ratingPreset === "unrated") {
        if (entry.rating !== null) return false;
      } else if (filters.ratingPreset !== "all") {
        if (
          entry.rating === null ||
          entry.rating < filters.ratingMin ||
          entry.rating > filters.ratingMax
        ) {
          return false;
        }
      }

      if (filters.selectedCategories.length > 0) {
        const hasCat = entry.tags.some((t) =>
          filters.selectedCategories.includes(t.categorySlug)
        );
        if (!hasCat) return false;
      }

      if (filters.evolvedOnly && !entry.hasEvolved) {
        return false;
      }

      if (filters.watchedMultipleOnly && entry.watchCount < 2) {
        return false;
      }

      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      switch (filters.sortBy) {
        case "highest_rated": {
          const ra = a.rating ?? -1;
          const rb = b.rating ?? -1;
          if (rb !== ra) return rb - ra;
          return getEntryLatestActivityMs(b) - getEntryLatestActivityMs(a);
        }
        case "most_watched":
          if (b.watchCount !== a.watchCount) return b.watchCount - a.watchCount;
          return getEntryLatestActivityMs(b) - getEntryLatestActivityMs(a);
        case "most_notes":
          if (b.notes.length !== a.notes.length) {
            return b.notes.length - a.notes.length;
          }
          return getEntryLatestActivityMs(b) - getEntryLatestActivityMs(a);
        case "last_watched":
        default: {
          const wa = a.lastWatchedAt?.getTime() || getEntryLatestActivityMs(a);
          const wb = b.lastWatchedAt?.getTime() || getEntryLatestActivityMs(b);
          return wb - wa;
        }
      }
    });

    return sorted.map((entry) => ({
      entry,
      noteMatch: noteMatchMap.get(entry.videoId) || null,
    }));
  }, [activeEntries, debouncedQuery, filters, fuse]);

  const selectedEntry = useMemo(
    () => activeEntries.find((e) => e.videoId === selectedVideoId) || null,
    [activeEntries, selectedVideoId]
  );

  const handleAddReflection = async (params: {
    videoId: string;
    content: string;
    visibility: NoteVisibility;
    ratingSnapshot: number | null;
  }) => {
    if (!user) return;
    const created = await addVideoNote({
      userId: user.uid,
      videoId: params.videoId,
      content: params.content,
      visibility: params.visibility,
      videoTimestampSec: null,
      ratingSnapshot: params.ratingSnapshot,
    });
    if (!created) return;

    setEntries((prev) => {
      const next = prev.map((item) => {
        if (item.videoId !== params.videoId) return item;
        const nextNotes = [...item.notes, created].sort(
          (a, b) => a.createdAt.getTime() - b.createdAt.getTime()
        );
        return {
          ...item,
          notes: nextNotes,
          hasEvolved:
            nextNotes.length >= 2 || item.ratingHistory.length >= 2,
        };
      });
      vaultMemoryCache.set(user.uid, next);
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-zinc-950 pb-24">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto max-w-2xl space-y-3 px-3.5 py-3.5 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-600/20 text-purple-400 ring-1 ring-purple-500/30">
                <Archive className="h-4 w-4" />
              </div>
              <div>
                <h1 className="text-sm font-semibold text-zinc-100">
                  Memory Vault{" "}
                  {user && (
                    <span className="font-normal text-zinc-400">
                      ({activeEntries.length})
                    </span>
                  )}
                </h1>
                <p className="text-[11px] text-zinc-500">
                  Search notes, ratings &amp; how your thoughts evolved
                </p>
              </div>
            </div>

            {user && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-500/15 px-3 py-1.5 text-xs font-semibold text-purple-200 transition hover:bg-purple-500/25"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  <span>Import</span>
                </button>

                {activeEntries.length > 0 && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setExportOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700/80 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800"
                    >
                      <Download className="h-3.5 w-3.5 text-purple-400" />
                      <span>Export</span>
                    </button>

                    {exportOpen && (
                      <div className="absolute right-0 mt-1.5 w-48 overflow-hidden rounded-xl border border-zinc-700/80 bg-zinc-900 p-1 shadow-xl">
                        <button
                          type="button"
                          onClick={() => {
                            downloadVaultBackup(activeEntries, "json");
                            setExportOpen(false);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                        >
                          <FileJson className="h-3.5 w-3.5 text-amber-400" />
                          <span>Export Vault (JSON)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            downloadVaultBackup(activeEntries, "markdown");
                            setExportOpen(false);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                        >
                          <FileText className="h-3.5 w-3.5 text-purple-400" />
                          <span>Export Vault (Markdown)</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Fuzzy-search titles, old notes, categories, or cues..."
              aria-label="Search Memory Vault"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 py-2 pl-9 pr-9 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-purple-500/70 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Clear Vault search"
                className="absolute right-2 top-2 rounded-lg p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-3.5 pt-4 sm:px-5">
        {loadError && (
          <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 px-3.5 py-2.5 text-xs text-purple-300">
            {loadError}
          </div>
        )}

        {authLoading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-24 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/50"
              />
            ))}
          </div>
        ) : !user ? (
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-6 text-center">
            <Archive className="mx-auto mb-2.5 h-7 w-7 text-purple-400" />
            <h2 className="text-base font-semibold text-zinc-100">
              Sign in to open your Memory Vault
            </h2>
            <p className="mx-auto mt-1 max-w-md text-xs text-zinc-400">
              Search across your past reflections, filter videos by your 0–10
              ratings, and compare how your thinking evolved between watches.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {isConfigured ? (
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Sign In with Google</span>
                </button>
              ) : (
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-purple-500"
                >
                  <span>Go to Watch</span>
                </Link>
              )}
            </div>
          </div>
        ) : (
          <>
            <VaultFilters
              filters={filters}
              availableCategories={availableCategories}
              onChange={setFilters}
            />

            {loadingVault ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-28 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/50"
                  />
                ))}
              </div>
            ) : activeEntries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-800 px-4 py-10 text-center">
                <p className="text-sm font-medium text-zinc-300">
                  Your Memory Vault is empty
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Watch a video for 30s, save a 0–10 rating, write a note, or
                  mark a category on the Watch tab to build your Vault.
                </p>
                <Link
                  href="/"
                  className="mt-4 inline-flex rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-purple-500"
                >
                  Load a Video
                </Link>
              </div>
            ) : results.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-800 px-4 py-8 text-center">
                <p className="text-xs font-medium text-zinc-300">
                  No memories match your search or active filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setFilters(DEFAULT_FILTERS);
                  }}
                  className="mt-3 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="px-1 text-[11px] font-medium text-zinc-500">
                  Showing {results.length} of {activeEntries.length}{" "}
                  {activeEntries.length === 1 ? "video" : "videos"}
                </p>

                {results.map(({ entry, noteMatch }) => {
                  const latestNote =
                    entry.notes.length > 0
                      ? entry.notes[entry.notes.length - 1]
                      : null;

                  return (
                    <button
                      key={entry.videoId}
                      type="button"
                      onClick={() => setSelectedVideoId(entry.videoId)}
                      className="group flex w-full flex-col gap-2.5 rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-3.5 text-left transition hover:border-zinc-700 hover:bg-zinc-900"
                    >
                      <div className="flex gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={entry.thumbnailUrl}
                          alt={entry.title}
                          className="h-20 w-32 shrink-0 rounded-xl object-cover"
                        />

                        <div className="flex min-w-0 flex-1 flex-col justify-between">
                          <div>
                            <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-zinc-100 group-hover:text-purple-300 sm:text-sm">
                              {entry.title}
                            </h3>
                            <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                              {entry.authorName}
                            </p>
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {entry.rating !== null && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                                {entry.rating}/10
                              </span>
                            )}
                            {entry.hasEvolved && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/40 bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                                <Sparkles className="h-2.5 w-2.5" />
                                Evolved
                              </span>
                            )}
                            <span className="text-[10px] text-zinc-400">
                              Watched {entry.watchCount}x &bull;{" "}
                              {entry.notes.length}{" "}
                              {entry.notes.length === 1 ? "note" : "notes"}
                            </span>
                          </div>
                        </div>
                      </div>

                      {entry.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {entry.tags.map((t) => (
                            <span
                              key={t.id}
                              className="inline-flex items-center gap-0.5 rounded-full border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[10px] text-zinc-300"
                            >
                              <Hash className="h-2.5 w-2.5 text-purple-400" />
                              {t.categoryLabel}
                            </span>
                          ))}
                        </div>
                      )}

                      {noteMatch && typeof noteMatch.value === "string" ? (
                        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-xs text-zinc-200">
                          <span className="mr-1.5 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                            <MessageSquareText className="h-3 w-3" />
                            Matched Note:
                          </span>
                          <span className="leading-relaxed">
                            {renderHighlightedSnippet(
                              noteMatch.value,
                              noteMatch.indices
                            )}
                          </span>
                        </div>
                      ) : latestNote ? (
                        <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3 py-2 text-xs text-zinc-400">
                          <span className="mr-1.5 font-medium text-zinc-300">
                            Latest note:
                          </span>
                          <span className="line-clamp-2">{latestNote.content}</span>
                        </div>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>

      <VaultDetailModal
        key={selectedEntry?.videoId || "none"}
        entry={selectedEntry}
        onClose={() => setSelectedVideoId(null)}
        onAddReflection={handleAddReflection}
      />

      {user && (
        <TakeoutImportModal
          open={importOpen}
          uid={user.uid}
          onClose={() => setImportOpen(false)}
          onImportComplete={async () => {
            const refreshed = await fetchUserVaultEntries(user.uid);
            vaultMemoryCache.set(user.uid, refreshed);
            setEntries(refreshed);
            setLoadedUid(user.uid);
          }}
        />
      )}
    </div>
  );
}
