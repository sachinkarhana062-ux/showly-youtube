"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { getFallbackThumbnailUrl, getYouTubeWatchUrl } from "@/lib/youtube";
import type { VideoMetadata } from "@/types";

interface YTPlayerInstance {
  destroy: () => void;
  getCurrentTime: () => number;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

export function preloadYouTubeIframeAPI(): void {
  if (typeof window === "undefined") return;
  void loadYouTubeIframeAPI();
}

function loadYouTubeIframeAPI(): Promise<YTNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Browser only"));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise((resolve) => {
    const existingReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (existingReady) existingReady();
      if (window.YT) resolve(window.YT);
    };

    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      tag.async = true;
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

interface YouTubePlayerProps {
  videoId: string;
  metadata: VideoMetadata | null;
  seekToSec: number | null;
  onWatchThresholdReached: () => void;
  onSessionSecondsChange?: (seconds: number, logged: boolean) => void;
  onPlaybackTimeChange?: (seconds: number | null) => void;
}

const WATCH_THRESHOLD_SECONDS = 30;

export function YouTubePlayer({
  videoId,
  metadata,
  seekToSec,
  onWatchThresholdReached,
  onSessionSecondsChange,
  onPlaybackTimeChange,
}: YouTubePlayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const watchedSecondsRef = useRef<number>(0);
  const loggedSessionRef = useRef<boolean>(false);

  const onThresholdRef = useRef(onWatchThresholdReached);
  const onSessionSecRef = useRef(onSessionSecondsChange);
  const onPlaybackTimeRef = useRef(onPlaybackTimeChange);

  useEffect(() => {
    onThresholdRef.current = onWatchThresholdReached;
    onSessionSecRef.current = onSessionSecondsChange;
    onPlaybackTimeRef.current = onPlaybackTimeChange;
  }, [onWatchThresholdReached, onSessionSecondsChange, onPlaybackTimeChange]);

  const [embedErrorCode, setEmbedErrorCode] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    const clearTimer = () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };

    watchedSecondsRef.current = 0;
    loggedSessionRef.current = false;

    loadYouTubeIframeAPI()
      .then((YT) => {
        if (cancelled || !hostRef.current) return;

        // Fresh mount point inside container because YT.Player replaces target element
        hostRef.current.innerHTML = "";
        const mountEl = document.createElement("div");
        mountEl.className = "h-full w-full";
        hostRef.current.appendChild(mountEl);

        playerRef.current = new YT.Player(mountEl, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
          },
          events: {
            onStateChange: (event) => {
              if (event.data === YT.PlayerState.PLAYING) {
                clearTimer();
                intervalRef.current = setInterval(() => {
                  watchedSecondsRef.current += 1;
                  const currentPlayhead = playerRef.current?.getCurrentTime?.();
                  if (typeof currentPlayhead === "number") {
                    onPlaybackTimeRef.current?.(Math.floor(currentPlayhead));
                  }

                  if (
                    watchedSecondsRef.current >= WATCH_THRESHOLD_SECONDS &&
                    !loggedSessionRef.current
                  ) {
                    loggedSessionRef.current = true;
                    onSessionSecRef.current?.(watchedSecondsRef.current, true);
                    onThresholdRef.current();
                  } else {
                    onSessionSecRef.current?.(
                      watchedSecondsRef.current,
                      loggedSessionRef.current
                    );
                  }
                }, 1000);
              } else {
                clearTimer();
                const currentPlayhead = playerRef.current?.getCurrentTime?.();
                if (typeof currentPlayhead === "number") {
                  onPlaybackTimeRef.current?.(Math.floor(currentPlayhead));
                }
              }
            },
            onError: (event) => {
              clearTimer();
              setEmbedErrorCode(event.data);
            },
          },
        });
      })
      .catch(() => {
        // Ignore if unmounted
      });

    return () => {
      cancelled = true;
      clearTimer();
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore teardown errors
      }
      playerRef.current = null;
    };
  }, [videoId]);

  useEffect(() => {
    if (seekToSec === null || !playerRef.current) return;
    try {
      playerRef.current.seekTo(seekToSec, true);
    } catch {
      // Player not ready or blocked
    }
  }, [seekToSec]);

  const isEmbeddingBlocked = embedErrorCode === 101 || embedErrorCode === 150;
  const watchUrl = getYouTubeWatchUrl(videoId);
  const thumbUrl = metadata?.thumbnailUrl || getFallbackThumbnailUrl(videoId);

  if (embedErrorCode !== null) {
    return (
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={thumbUrl}
          alt={metadata?.title || "YouTube video thumbnail"}
          className="h-full w-full object-cover opacity-30 blur-[2px]"
        />
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-t from-zinc-950/95 via-zinc-950/75 to-zinc-950/60 p-5 text-center">
          <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h3 className="text-sm font-semibold text-zinc-100 sm:text-base">
            {isEmbeddingBlocked
              ? "Embedding disabled by video owner"
              : `Video unavailable to embed (Error ${embedErrorCode})`}
          </h3>
          <p className="mt-1 max-w-md text-xs text-zinc-400">
            You can watch directly on YouTube and still use your personal rating, notes,
            and watch log below.
          </p>
          <a
            href={watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-purple-500"
          >
            <span>Watch on YouTube</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-zinc-800 bg-black shadow-lg shadow-black/50">
      <div ref={hostRef} className="h-full w-full" />
    </div>
  );
}
