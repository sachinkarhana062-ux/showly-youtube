"use client";

import React, { useState } from "react";
import { CalendarClock, ChevronRight, Clock, History, Lock, Users, X } from "lucide-react";
import type { WatchLog } from "@/types";

interface WatchHistoryBarProps {
  logs: WatchLog[];
  sessionSeconds: number;
  sessionLogged: boolean;
  isSignedIn: boolean;
  onToggleShareLog?: (logId: string, nextShared: boolean) => Promise<void>;
}

function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function WatchHistoryBar({
  logs,
  sessionSeconds,
  sessionLogged,
  isSignedIn,
  onToggleShareLog,
}: WatchHistoryBarProps) {
  const [open, setOpen] = useState(false);

  const count = logs.length;
  const latestLog = logs[0] || null;
  const remaining = Math.max(0, 30 - sessionSeconds);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group flex w-full items-center justify-between gap-3 rounded-xl border border-zinc-800/90 bg-zinc-900/70 px-3.5 py-2.5 text-left transition hover:border-zinc-700 hover:bg-zinc-900"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-zinc-300">
            <History className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            {count > 0 && latestLog ? (
              <p className="truncate text-xs font-medium text-zinc-200">
                Last watched: {formatDateTime(latestLog.watchedAt)} &bull; Watched{" "}
                {count} {count === 1 ? "time" : "times"}
              </p>
            ) : (
              <p className="truncate text-xs font-medium text-zinc-400">
                Not watched yet &bull;{" "}
                {isSignedIn
                  ? "Auto-logs after 30s of playback"
                  : "Sign in to save watch history"}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {sessionLogged ? (
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
              Logged
            </span>
          ) : sessionSeconds > 0 && isSignedIn ? (
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-medium tabular-nums text-zinc-400">
              {remaining}s left
            </span>
          ) : null}
          <ChevronRight className="h-4 w-4 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-zinc-300" />
        </div>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Watch History"
            className="w-full max-w-md rounded-t-3xl border border-zinc-700/80 bg-zinc-900 p-5 shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-purple-400" />
                <h2 className="text-base font-semibold text-zinc-100">
                  Watch History ({count})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close watch history"
                className="rounded-full p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {count === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950/60 px-4 py-8 text-center">
                <Clock className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
                <p className="text-sm font-medium text-zinc-300">No watch entries yet</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {isSignedIn
                    ? "Play this video for at least 30 seconds and it will be logged here automatically."
                    : "Sign in with Google to start tracking your watch timestamps."}
                </p>
              </div>
            ) : (
              <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {logs.map((log, index) => (
                  <li
                    key={log.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-800 text-[11px] font-semibold text-zinc-300">
                        #{count - index}
                      </span>
                      <span className="text-xs font-medium text-zinc-200">
                        {formatDateTime(log.watchedAt)}
                      </span>
                    </div>

                    {onToggleShareLog ? (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleShareLog(log.id, !log.isSharedWithFollowers)
                        }
                        title="Toggle whether this watch appears in Friends' Activity Feed"
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition ${
                          log.isSharedWithFollowers
                            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                            : "border-zinc-700 bg-zinc-800 text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {log.isSharedWithFollowers ? (
                          <>
                            <Users className="h-2.5 w-2.5" />
                            <span>Shared</span>
                          </>
                        ) : (
                          <>
                            <Lock className="h-2.5 w-2.5" />
                            <span>Private</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-400">
                        {log.isSharedWithFollowers ? "Shared" : "Private"}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  );
}
