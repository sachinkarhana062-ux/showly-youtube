"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  Compass,
  Hash,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import {
  CURATED_CATEGORIES,
  createCategoryIfNew,
  fetchAllCategories,
  isValidCategorySlug,
  normalizeCategorySlug,
} from "@/lib/categories";
import { fetchCategoryVideoCounts } from "@/lib/tags";
import type { Category } from "@/types";

export default function ExplorePage() {
  const { user } = useAuth();
  const [categories, setCategories] = useState<Category[]>(CURATED_CATEGORIES);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchAllCategories(Boolean(user))
      .then((list) => {
        if (!cancelled) setCategories(list);
      })
      .catch(() => {});

    if (user) {
      fetchCategoryVideoCounts()
        .then((map) => {
          if (!cancelled) setCounts(map);
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [user]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.slug.includes(q) ||
        c.description.toLowerCase().includes(q)
    );
  }, [categories, search]);

  const previewSlug = normalizeCategorySlug(newLabel);

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || creating) return;
    setErrorMsg(null);
    setCreating(true);
    try {
      const created = await createCategoryIfNew({
        label: newLabel,
        description: newDesc,
        createdBy: user.uid,
      });
      setCategories((prev) => {
        if (prev.some((c) => c.slug === created.slug)) return prev;
        return [...prev, created];
      });
      setNewLabel("");
      setNewDesc("");
      setCreateOpen(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to create category."
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 pb-24">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto max-w-2xl space-y-3 px-3.5 py-3.5 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-600/20 text-purple-400 ring-1 ring-purple-500/30">
                <Compass className="h-4 w-4" />
              </div>
              <div>
                <h1 className="text-sm font-semibold text-zinc-100">
                  Explore Categories
                </h1>
                <p className="text-[11px] text-zinc-500">
                  Subreddit-style topic vaults &amp; community feeds
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCreateOpen((prev) => !prev)}
              disabled={!user}
              title={
                user ? "Create a new category" : "Sign in to create categories"
              }
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-700/80 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-100 transition hover:border-zinc-600 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {createOpen ? (
                <>
                  <X className="h-3.5 w-3.5" />
                  <span>Cancel</span>
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5 text-purple-400" />
                  <span>New</span>
                </>
              )}
            </button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search categories (e.g. philosophy, tech, fitness)..."
              aria-label="Search categories"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-purple-500/70 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-3 px-3.5 pt-4 sm:px-5">
        {createOpen && (
          <form
            onSubmit={handleCreateCategory}
            className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-100">
                Create Category
              </h2>
              {previewSlug && (
                <span
                  className={`font-mono text-[11px] ${
                    isValidCategorySlug(previewSlug)
                      ? "text-emerald-400"
                      : "text-purple-400"
                  }`}
                >
                  c/{previewSlug}
                </span>
              )}
            </div>

            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Category name (e.g., Systems & Design)"
              maxLength={48}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-purple-500/70 focus:outline-none"
            />

            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Short description (optional)"
              maxLength={140}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-purple-500/70 focus:outline-none"
            />

            {errorMsg && (
              <p className="text-xs text-purple-400" role="alert">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={!isValidCategorySlug(previewSlug) || creating}
              className="w-full rounded-xl bg-purple-600 py-2 text-xs font-semibold text-white transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {creating ? "Creating..." : "Create Category"}
            </button>
          </form>
        )}

        <div className="space-y-2.5">
          {filtered.map((cat) => {
            const count = counts[cat.slug] || 0;
            return (
              <Link
                key={cat.slug}
                href={`/c/${cat.slug}`}
                className="group flex items-center justify-between gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-4 transition hover:border-zinc-700 hover:bg-zinc-900"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-sm font-semibold text-zinc-100 group-hover:text-purple-300">
                      <Hash className="h-3.5 w-3.5 text-purple-400" />
                      {cat.label}
                    </span>
                    <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                      c/{cat.slug}
                    </span>
                    {cat.isCurated && (
                      <span className="inline-flex items-center gap-0.5 rounded-full border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[10px] font-medium text-purple-300">
                        <Sparkles className="h-2.5 w-2.5" />
                        Curated
                      </span>
                    )}
                  </div>
                  {cat.description && (
                    <p className="line-clamp-2 text-xs text-zinc-400">
                      {cat.description}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded-full border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] font-medium tabular-nums text-zinc-300">
                    {count} {count === 1 ? "video" : "videos"}
                  </span>
                  <ChevronRight className="h-4 w-4 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-zinc-300" />
                </div>
              </Link>
            );
          })}

          {filtered.length === 0 && (
            <div className="rounded-2xl border border-dashed border-zinc-800 px-4 py-8 text-center text-xs text-zinc-500">
              No categories match &ldquo;{search}&rdquo;.
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
