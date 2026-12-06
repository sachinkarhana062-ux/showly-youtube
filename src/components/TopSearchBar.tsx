"use client";

import React, { useState } from "react";
import { ClipboardPaste, LogIn, LogOut, Play, Search, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

interface TopSearchBarProps {
  onSubmitUrl: (rawInput: string) => void;
  initialValue?: string;
  errorMsg?: string | null;
}

export function TopSearchBar({
  onSubmitUrl,
  initialValue = "",
  errorMsg = null,
}: TopSearchBarProps) {
  const { user, loading, signInWithGoogle, signOutUser, isConfigured } = useAuth();
  const [input, setInput] = useState(initialValue);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    onSubmitUrl(input.trim());
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setInput(text.trim());
        onSubmitUrl(text.trim());
      }
    } catch {
      // Clipboard permission declined or unavailable
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-2xl flex-col gap-2.5 px-3.5 py-3 sm:px-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-purple-700 shadow-sm shadow-purple-950/70">
              <Play className="h-4 w-4 fill-white text-white" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-zinc-100">
                Showly <span className="font-normal text-zinc-400">for YouTube</span>
              </h1>
              <p className="text-[11px] leading-none text-zinc-500">
                Personal Memory Log
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {loading ? (
              <div className="h-8 w-20 animate-pulse rounded-full bg-zinc-800" />
            ) : user ? (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 py-1 pl-1.5 pr-2.5">
                  {user.photoURL ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.photoURL}
                      alt={user.displayName || "User"}
                      className="h-5 w-5 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-5 w-5 items-center justify-center rounded-full bg-purple-600 text-[10px] font-bold text-white">
                      {(user.displayName || user.email || "U")[0].toUpperCase()}
                    </div>
                  )}
                  <span className="max-w-[90px] truncate text-xs font-medium text-zinc-200">
                    {user.displayName?.split(" ")[0] || "Signed In"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={signOutUser}
                  title="Sign out"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={!isConfigured}
                title={
                  isConfigured
                    ? "Sign in with Google"
                    : "Configure .env.local Firebase keys to sign in"
                }
                className="flex items-center gap-1.5 rounded-full bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="relative flex flex-1 items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-zinc-500" />
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Paste any YouTube URL or 11-char ID..."
              aria-label="YouTube URL or video ID"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/90 py-2.5 pl-9 pr-16 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-purple-500/70 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
            />
            <div className="absolute right-1.5 flex items-center gap-1">
              {input && (
                <button
                  type="button"
                  onClick={() => setInput("")}
                  aria-label="Clear URL"
                  className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={handlePaste}
                title="Paste from clipboard"
                className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="shrink-0 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-500 active:scale-[0.98]"
          >
            Load
          </button>
        </form>

        {errorMsg && (
          <p className="text-xs text-purple-400" role="alert">
            {errorMsg}
          </p>
        )}
      </div>
    </header>
  );
}
