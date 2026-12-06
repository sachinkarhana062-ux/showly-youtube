"use client";

import React, { useState } from "react";
import { Lock, Star, Trash2, X } from "lucide-react";

interface RatingControlProps {
  score: number | null;
  saving: boolean;
  disabled: boolean;
  onSelectScore: (score: number) => Promise<void>;
  onClearScore: () => Promise<void>;
}

const SCORES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function RatingControl({
  score,
  saving,
  disabled,
  onSelectScore,
  onClearScore,
}: RatingControlProps) {
  const [open, setOpen] = useState(false);

  const handlePick = async (value: number) => {
    await onSelectScore(value);
    setOpen(false);
  };

  const handleClear = async () => {
    await onClearScore();
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled || saving}
        className={`flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${
          score !== null
            ? "border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/20"
            : "border-zinc-700/80 bg-zinc-900 text-zinc-100 hover:border-zinc-600 hover:bg-zinc-800"
        }`}
      >
        <Star
          className={`h-4 w-4 ${
            score !== null ? "fill-amber-400 text-amber-400" : "text-zinc-400"
          }`}
        />
        <span>{score !== null ? `Rated ${score}/10` : "Rate"}</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Personal Rating"
            className="w-full max-w-md rounded-t-3xl border border-zinc-700/80 bg-zinc-900 p-5 shadow-2xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                <h2 className="text-base font-semibold text-zinc-100">
                  Personal Rating (0–10)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close rating picker"
                className="rounded-full p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4 flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-xs text-zinc-400">
              <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <span>Personal only — saved to your log and does not affect YouTube.</span>
            </div>

            <div className="grid grid-cols-6 gap-2">
              {SCORES.map((val) => {
                const selected = score === val;
                return (
                  <button
                    key={val}
                    type="button"
                    disabled={saving}
                    onClick={() => handlePick(val)}
                    className={`flex h-11 items-center justify-center rounded-xl border text-sm font-bold transition active:scale-95 ${
                      selected
                        ? "border-amber-400 bg-amber-500 text-zinc-950 shadow-sm"
                        : "border-zinc-800 bg-zinc-900 text-zinc-200 hover:border-zinc-600 hover:bg-zinc-800"
                    }`}
                  >
                    {val}
                  </button>
                );
              })}
            </div>

            {score !== null && (
              <button
                type="button"
                disabled={saving}
                onClick={handleClear}
                className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-800 py-2 text-xs font-medium text-zinc-400 transition hover:border-purple-500/40 hover:bg-purple-500/10 hover:text-purple-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove rating</span>
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
