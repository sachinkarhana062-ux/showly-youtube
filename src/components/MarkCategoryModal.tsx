"use client";

import React, { useMemo, useState } from "react";
import { Check, Globe, Lock, Plus, Search, Users, X } from "lucide-react";
import { isValidCategorySlug, normalizeCategorySlug } from "@/lib/categories";
import type { Category, TagScope } from "@/types";

interface MarkCategoryModalProps {
  open: boolean;
  onClose: () => void;
  categories: Category[];
  markedSlugs: string[];
  saving: boolean;
  onCreateCategory: (label: string, description?: string) => Promise<Category>;
  onSubmitTag: (params: {
    category: Category;
    scope: TagScope;
    shortNote: string;
  }) => Promise<void>;
}

const SCOPE_OPTIONS: {
  value: TagScope;
  label: string;
  hint: string;
  Icon: typeof Lock;
}[] = [
  {
    value: "personal",
    label: "Personal Only",
    hint: "Saved only to your personal Vault",
    Icon: Lock,
  },
  {
    value: "followers",
    label: "Followers",
    hint: "Visible to accepted followers",
    Icon: Users,
  },
  {
    value: "community",
    label: "Community",
    hint: "Merges into community tags (+1 accuracy vote)",
    Icon: Globe,
  },
];

export function MarkCategoryModal({
  open,
  onClose,
  categories,
  markedSlugs,
  saving,
  onCreateCategory,
  onSubmitTag,
}: MarkCategoryModalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSlug, setSelectedSlug] = useState<string>("");
  const [scope, setScope] = useState<TagScope>("personal");
  const [shortNote, setShortNote] = useState("");
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const normalizedQuerySlug = useMemo(
    () => normalizeCategorySlug(searchQuery),
    [searchQuery]
  );

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.slug.includes(q) ||
        c.description.toLowerCase().includes(q)
    );
  }, [categories, searchQuery]);

  const exactMatchExists = useMemo(
    () =>
      Boolean(
        normalizedQuerySlug &&
          categories.some((c) => c.slug === normalizedQuerySlug)
      ),
    [categories, normalizedQuerySlug]
  );

  const canCreateNew =
    searchQuery.trim().length > 0 &&
    isValidCategorySlug(normalizedQuerySlug) &&
    !exactMatchExists;

  const selectedCategory = useMemo(
    () => categories.find((c) => c.slug === selectedSlug) || null,
    [categories, selectedSlug]
  );

  if (!open) return null;

  const handleCreate = async () => {
    if (!canCreateNew || creating) return;
    setErrorMsg(null);
    setCreating(true);
    try {
      const created = await onCreateCategory(searchQuery.trim());
      setSelectedSlug(created.slug);
      setSearchQuery(created.label);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not create category."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCategory || saving) return;
    setErrorMsg(null);
    try {
      await onSubmitTag({
        category: selectedCategory,
        scope,
        shortNote: shortNote.trim(),
      });
      setShortNote("");
      setSelectedSlug("");
      setSearchQuery("");
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save tag.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Mark Category"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-zinc-700/80 bg-zinc-900 p-5 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              Mark Category
            </h2>
            <p className="text-xs text-zinc-400">
              Bookmark this video under a subreddit-style topic
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close mark category modal"
            className="rounded-full p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search categories or type a new one..."
                className="w-full rounded-xl border border-zinc-700/80 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-purple-500/70 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
              />
            </div>

            {canCreateNew && (
              <button
                type="button"
                disabled={creating}
                onClick={handleCreate}
                className="flex w-full items-center justify-between rounded-xl border border-purple-500/40 bg-purple-500/10 px-3 py-2 text-left text-xs font-medium text-purple-200 transition hover:bg-purple-500/20 disabled:opacity-50"
              >
                <span className="flex items-center gap-1.5">
                  <Plus className="h-3.5 w-3.5 text-purple-400" />
                  <span>
                    Create <strong>c/{normalizedQuerySlug}</strong>
                  </span>
                </span>
                <span className="text-[11px] text-purple-300">
                  {creating ? "Creating..." : "New"}
                </span>
              </button>
            )}

            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
              {filteredCategories.map((cat) => {
                const isSelected = selectedSlug === cat.slug;
                const alreadyMarked = markedSlugs.includes(cat.slug);
                return (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => setSelectedSlug(cat.slug)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                      isSelected
                        ? "border-purple-500 bg-purple-500/15"
                        : "border-zinc-800 bg-zinc-950/70 hover:border-zinc-700 hover:bg-zinc-950"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-zinc-100">
                          {cat.label}
                        </span>
                        <span className="font-mono text-[10px] text-zinc-500">
                          c/{cat.slug}
                        </span>
                      </div>
                      {cat.description && (
                        <p className="truncate text-[11px] text-zinc-400">
                          {cat.description}
                        </p>
                      )}
                    </div>
                    {isSelected ? (
                      <Check className="h-4 w-4 shrink-0 text-purple-400" />
                    ) : alreadyMarked ? (
                      <span className="shrink-0 rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-400">
                        Marked
                      </span>
                    ) : null}
                  </button>
                );
              })}

              {filteredCategories.length === 0 && !canCreateNew && (
                <p className="py-3 text-center text-xs text-zinc-500">
                  No matching categories. Type a name above to create one.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-300">
              Visibility Scope
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {SCOPE_OPTIONS.map((opt) => {
                const active = scope === opt.value;
                const Icon = opt.Icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setScope(opt.value)}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2 text-center transition ${
                      active
                        ? "border-purple-500/70 bg-purple-500/15 text-purple-200"
                        : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="text-[11px] font-semibold">{opt.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-zinc-400">
              {SCOPE_OPTIONS.find((o) => o.value === scope)?.hint}
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tag-recall-cue"
              className="text-xs font-medium text-zinc-300"
            >
              1-line recall cue <span className="text-zinc-500">(optional)</span>
            </label>
            <input
              id="tag-recall-cue"
              type="text"
              maxLength={140}
              value={shortNote}
              onChange={(e) => setShortNote(e.target.value)}
              placeholder="e.g., Best visual intuition of gradient descent"
              className="w-full rounded-xl border border-zinc-700/80 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-purple-500/70 focus:outline-none"
            />
          </div>

          {errorMsg && (
            <p className="text-xs text-purple-400" role="alert">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={!selectedCategory || saving}
            className="w-full rounded-xl bg-purple-600 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving
              ? "Saving Tag..."
              : selectedCategory
                ? `Save to c/${selectedCategory.slug}`
                : "Select a Category"}
          </button>
        </form>
      </div>
    </div>
  );
}
