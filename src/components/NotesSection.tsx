"use client";

import React, { useState } from "react";
import { Clock, Lock, MessageSquarePlus, Trash2, Users } from "lucide-react";
import { formatPlaybackSeconds } from "@/lib/youtube";
import type { NoteVisibility, VideoNote } from "@/types";

interface NotesSectionProps {
  notes: VideoNote[];
  currentPlaybackSec: number | null;
  disabled: boolean;
  saving: boolean;
  composerOpen: boolean;
  onToggleComposer: () => void;
  onAddNote: (params: {
    content: string;
    visibility: NoteVisibility;
    videoTimestampSec: number | null;
  }) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onSeekToTimestamp?: (sec: number) => void;
}

function formatNoteDate(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function NotesSection({
  notes,
  currentPlaybackSec,
  disabled,
  saving,
  composerOpen,
  onToggleComposer,
  onAddNote,
  onDeleteNote,
  onSeekToTimestamp,
}: NotesSectionProps) {
  const [content, setContent] = useState("");
  const [visibility, setVisibility] = useState<NoteVisibility>("only_me");
  const [includeTimestamp, setIncludeTimestamp] = useState(true);

  const formattedPlayhead = formatPlaybackSeconds(currentPlaybackSec);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || disabled || saving) return;

    await onAddNote({
      content: content.trim(),
      visibility,
      videoTimestampSec:
        includeTimestamp && currentPlaybackSec !== null ? currentPlaybackSec : null,
    });
    setContent("");
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-zinc-100">
            My Notes ({notes.length})
          </h3>
          <p className="text-xs text-zinc-500">
            Timestamped reflections across rewatches
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleComposer}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700/80 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <MessageSquarePlus className="h-3.5 w-3.5 text-rose-400" />
          <span>{composerOpen ? "Hide Editor" : "Add Note"}</span>
        </button>
      </div>

      {composerOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/75 p-4"
        >
          <textarea
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write what you think of this video right now..."
            disabled={disabled || saving}
            maxLength={5000}
            className="w-full resize-y rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500/70 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
          />

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex rounded-xl border border-zinc-800 bg-zinc-950 p-0.5"
                role="group"
                aria-label="Note visibility"
              >
                <button
                  type="button"
                  onClick={() => setVisibility("only_me")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    visibility === "only_me"
                      ? "bg-zinc-800 text-zinc-100 shadow-xs"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Lock className="h-3 w-3" />
                  <span>Only Me</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility("followers_only")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    visibility === "followers_only"
                      ? "bg-rose-600/25 text-rose-300 shadow-xs"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Users className="h-3 w-3" />
                  <span>Followers Only</span>
                </button>
              </div>

              {formattedPlayhead && (
                <button
                  type="button"
                  onClick={() => setIncludeTimestamp((prev) => !prev)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                    includeTimestamp
                      ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                      : "border-zinc-800 bg-zinc-950 text-zinc-500"
                  }`}
                >
                  <Clock className="h-3 w-3" />
                  <span>@ {formattedPlayhead}</span>
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={!content.trim() || disabled || saving}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Note"}
            </button>
          </div>
        </form>
      )}

      {notes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800/90 bg-zinc-900/30 px-4 py-6 text-center">
          <p className="text-xs text-zinc-400">
            {disabled
              ? "Sign in with Google to write and save timestamped notes."
              : "No notes on this video yet. Capture your thoughts now to revisit later."}
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {notes.map((note) => {
            const videoTimeLabel = formatPlaybackSeconds(note.videoTimestampSec);
            return (
              <li
                key={note.id}
                className="rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-3.5"
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium text-zinc-400">
                      {formatNoteDate(note.createdAt)}
                    </span>

                    {note.visibility === "only_me" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-800/80 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                        <Lock className="h-2.5 w-2.5" />
                        Only Me
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 text-[10px] font-medium text-rose-300">
                        <Users className="h-2.5 w-2.5" />
                        Followers Only
                      </span>
                    )}

                    {videoTimeLabel && note.videoTimestampSec !== null && (
                      <button
                        type="button"
                        onClick={() => onSeekToTimestamp?.(note.videoTimestampSec!)}
                        className="inline-flex items-center gap-1 rounded-full border border-zinc-700/80 bg-zinc-950 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-300 transition hover:border-rose-500/50 hover:text-rose-300"
                      >
                        <Clock className="h-2.5 w-2.5" />
                        {videoTimeLabel}
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteNote(note.id)}
                    aria-label="Delete note"
                    className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
                  {note.content}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
