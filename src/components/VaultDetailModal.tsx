"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Clock,
  ExternalLink,
  GitCompare,
  History,
  Lock,
  MessageSquarePlus,
  Play,
  Sparkles,
  Star,
  Users,
  X,
} from "lucide-react";
import { formatTimeGap } from "@/lib/vault";
import { formatPlaybackSeconds } from "@/lib/youtube";
import type { NoteVisibility, VaultVideoEntry } from "@/types";

interface VaultDetailModalProps {
  entry: VaultVideoEntry | null;
  onClose: () => void;
  onAddReflection: (params: {
    videoId: string;
    content: string;
    visibility: NoteVisibility;
    ratingSnapshot: number | null;
  }) => Promise<void>;
}

type DetailView = "then_vs_now" | "timeline";

function formatFullDate(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function VaultDetailModal({
  entry,
  onClose,
  onAddReflection,
}: VaultDetailModalProps) {
  const canCompareNotes = Boolean(entry && entry.notes.length >= 2);
  const [selectedView, setSelectedView] = useState<DetailView | null>(null);

  const [composerOpen, setComposerOpen] = useState(false);
  const [reflectionText, setReflectionText] = useState("");
  const [visibility, setVisibility] = useState<NoteVisibility>("only_me");
  const [saving, setSaving] = useState(false);

  const activeView: DetailView =
    selectedView ?? (canCompareNotes ? "then_vs_now" : "timeline");

  const timelineEvents = useMemo(() => {
    if (!entry) return [];
    type EventItem =
      | { kind: "watch"; id: string; date: Date }
      | { kind: "rating"; id: string; date: Date; score: number }
      | {
          kind: "note";
          id: string;
          date: Date;
          content: string;
          visibility: NoteVisibility;
          videoTimestampSec: number | null;
          ratingSnapshot: number | null;
        };

    const items: EventItem[] = [];

    for (const w of entry.watchLogs) {
      items.push({ kind: "watch", id: `w_${w.id}`, date: w.watchedAt });
    }
    entry.ratingHistory.forEach((r, idx) => {
      items.push({
        kind: "rating",
        id: `r_${idx}_${r.updatedAt.getTime()}`,
        date: r.updatedAt,
        score: r.score,
      });
    });
    for (const n of entry.notes) {
      items.push({
        kind: "note",
        id: `n_${n.id}`,
        date: n.createdAt,
        content: n.content,
        visibility: n.visibility,
        videoTimestampSec: n.videoTimestampSec,
        ratingSnapshot: n.ratingSnapshot ?? null,
      });
    }

    items.sort((a, b) => a.date.getTime() - b.date.getTime());
    return items;
  }, [entry]);

  if (!entry) return null;

  const earliestNote = entry.notes[0] || null;
  const latestNote =
    entry.notes.length >= 2 ? entry.notes[entry.notes.length - 1] : null;
  const earliestRating = entry.ratingHistory[0] || null;
  const latestRating =
    entry.ratingHistory.length >= 2
      ? entry.ratingHistory[entry.ratingHistory.length - 1]
      : null;
  const ratingChanged =
    earliestRating && latestRating && earliestRating.score !== latestRating.score;

  const handleSaveReflection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reflectionText.trim() || saving) return;
    setSaving(true);
    try {
      await onAddReflection({
        videoId: entry.videoId,
        content: reflectionText.trim(),
        visibility,
        ratingSnapshot: entry.rating,
      });
      setReflectionText("");
      setComposerOpen(false);
    } finally {
      setSaving(false);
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
        aria-label={entry.title}
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-zinc-700/80 bg-zinc-900 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800 p-4">
          <div className="flex min-w-0 items-start gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={entry.thumbnailUrl}
              alt={entry.title}
              className="h-14 w-24 shrink-0 rounded-xl object-cover"
            />
            <div className="min-w-0">
              <h2 className="line-clamp-2 text-sm font-semibold text-zinc-100">
                {entry.title}
              </h2>
              <p className="mt-0.5 truncate text-[11px] text-zinc-400">
                {entry.authorName} &bull; Watched {entry.watchCount}{" "}
                {entry.watchCount === 1 ? "time" : "times"}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {entry.rating !== null && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                    <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                    {entry.rating}/10
                  </span>
                )}
                {entry.hasEvolved && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                    <Sparkles className="h-2.5 w-2.5" />
                    Evolved
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close memory detail"
            className="rounded-full p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* View Toggle & Open in Player */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-950/60 px-4 py-2.5">
          <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-900 p-0.5">
            <button
              type="button"
              onClick={() => setSelectedView("then_vs_now")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeView === "then_vs_now"
                  ? "bg-zinc-100 text-zinc-950"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <GitCompare className="h-3.5 w-3.5" />
              <span>Then vs. Now</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedView("timeline")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeView === "timeline"
                  ? "bg-zinc-100 text-zinc-950"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>Full Timeline ({timelineEvents.length})</span>
            </button>
          </div>

          <Link
            href={`/?v=${entry.videoId}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-purple-500"
          >
            <Play className="h-3 w-3 fill-white" />
            <span>Open in Player</span>
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {activeView === "then_vs_now" && (
            <div className="space-y-3">
              {earliestNote && latestNote ? (
                <>
                  {/* Time gap & rating evolution pills */}
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span className="rounded-full border border-violet-500/40 bg-violet-500/15 px-3 py-1 text-xs font-semibold text-violet-200">
                      {formatTimeGap(earliestNote.createdAt, latestNote.createdAt)}
                    </span>
                    {ratingChanged && earliestRating && latestRating && (
                      <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200">
                        Rating changed: {earliestRating.score} &rarr; {latestRating.score}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Then */}
                    <div className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-3.5">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                          Then (Earliest)
                        </span>
                        {(typeof earliestNote.ratingSnapshot === "number" ||
                          earliestRating) && (
                          <span className="text-[11px] font-semibold text-amber-300">
                            {typeof earliestNote.ratingSnapshot === "number"
                              ? earliestNote.ratingSnapshot
                              : earliestRating?.score}
                            /10
                          </span>
                        )}
                      </div>
                      <p className="mb-2 text-[11px] text-zinc-500">
                        {formatFullDate(earliestNote.createdAt)}
                      </p>
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-zinc-200">
                        {earliestNote.content}
                      </p>
                    </div>

                    {/* Now */}
                    <div className="rounded-2xl border border-purple-500/35 bg-purple-500/5 p-3.5">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="rounded-md bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-purple-300">
                          Now (Latest)
                        </span>
                        {(typeof latestNote.ratingSnapshot === "number" ||
                          entry.rating !== null) && (
                          <span className="text-[11px] font-semibold text-amber-300">
                            {typeof latestNote.ratingSnapshot === "number"
                              ? latestNote.ratingSnapshot
                              : entry.rating}
                            /10
                          </span>
                        )}
                      </div>
                      <p className="mb-2 text-[11px] text-zinc-400">
                        {formatFullDate(latestNote.createdAt)}
                      </p>
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-zinc-100">
                        {latestNote.content}
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/60 p-5 text-center">
                  <p className="text-xs font-medium text-zinc-300">
                    {entry.notes.length === 1
                      ? "You have 1 note on this video so far."
                      : "No written reflections yet."}
                  </p>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Add another reflection below after revisiting this video to
                    compare Then vs. Now.
                  </p>
                  {ratingChanged && earliestRating && latestRating && (
                    <p className="mt-2 inline-block rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300">
                      Rating changed: {earliestRating.score} &rarr; {latestRating.score}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {activeView === "timeline" && (
            <div className="space-y-2.5">
              {timelineEvents.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">
                  No timeline events recorded yet.
                </p>
              ) : (
                <ol className="relative space-y-3 border-l border-zinc-800 pl-4">
                  {timelineEvents.map((ev) => (
                    <li key={ev.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border border-zinc-900 bg-zinc-600" />
                      {ev.kind === "watch" && (
                        <div className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs">
                          <span className="font-medium text-zinc-300">
                            Watched video (30s+)
                          </span>
                          <span className="text-[11px] text-zinc-500">
                            {formatFullDate(ev.date)}
                          </span>
                        </div>
                      )}

                      {ev.kind === "rating" && (
                        <div className="flex items-center justify-between rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-200">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            Rated {ev.score}/10
                          </span>
                          <span className="text-[11px] text-amber-200/70">
                            {formatFullDate(ev.date)}
                          </span>
                        </div>
                      )}

                      {ev.kind === "note" && (
                        <div className="rounded-xl border border-zinc-800 bg-zinc-950/90 p-3">
                          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {ev.visibility === "only_me" ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                                  <Lock className="h-2.5 w-2.5" />
                                  Private
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 px-2 py-0.5 text-[10px] font-medium text-purple-300">
                                  <Users className="h-2.5 w-2.5" />
                                  Followers
                                </span>
                              )}
                              {ev.videoTimestampSec !== null && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] tabular-nums text-zinc-400">
                                  <Clock className="h-2.5 w-2.5" />
                                  {formatPlaybackSeconds(ev.videoTimestampSec)}
                                </span>
                              )}
                              {ev.ratingSnapshot !== null && (
                                <span className="text-[10px] font-semibold text-amber-300">
                                  Rating then: {ev.ratingSnapshot}/10
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-zinc-500">
                              {formatFullDate(ev.date)}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap text-xs leading-relaxed text-zinc-200">
                            {ev.content}
                          </p>
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}

          {/* Quick + Add New Reflection inside Drawer */}
          <div className="border-t border-zinc-800 pt-3">
            {!composerOpen ? (
              <button
                type="button"
                onClick={() => setComposerOpen(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-700/80 bg-zinc-950 py-2 text-xs font-semibold text-zinc-200 transition hover:border-purple-500/50 hover:text-purple-200"
              >
                <MessageSquarePlus className="h-3.5 w-3.5 text-purple-400" />
                <span>Add New Reflection</span>
              </button>
            ) : (
              <form onSubmit={handleSaveReflection} className="space-y-2.5">
                <textarea
                  rows={3}
                  value={reflectionText}
                  onChange={(e) => setReflectionText(e.target.value)}
                  placeholder="How has your thinking on this video changed?"
                  maxLength={5000}
                  className="w-full rounded-xl border border-zinc-700/80 bg-zinc-950 p-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-purple-500/70 focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
                    <button
                      type="button"
                      onClick={() => setVisibility("only_me")}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${
                        visibility === "only_me"
                          ? "bg-zinc-800 text-zinc-100"
                          : "text-zinc-400"
                      }`}
                    >
                      <Lock className="h-2.5 w-2.5" />
                      Only Me
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibility("followers_only")}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${
                        visibility === "followers_only"
                          ? "bg-purple-500/20 text-purple-300"
                          : "text-zinc-400"
                      }`}
                    >
                      <Users className="h-2.5 w-2.5" />
                      Followers Only
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setComposerOpen(false)}
                      className="rounded-lg px-2.5 py-1.5 text-xs text-zinc-400 hover:text-zinc-200"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!reflectionText.trim() || saving}
                      className="rounded-xl bg-purple-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-purple-500 disabled:opacity-50"
                    >
                      {saving ? "Saving..." : "Save Reflection"}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
