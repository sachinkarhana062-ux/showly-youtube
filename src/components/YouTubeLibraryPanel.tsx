"use client";

import React, { useEffect, useState } from "react";
import {
  ChevronLeft,
  Clapperboard,
  FolderSync,
  ListVideo,
  Play,
  RefreshCw,
  ThumbsUp,
  Tv,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { importTakeoutEntriesToFirestore } from "@/lib/takeoutImport";
import {
  fetchLikedYouTubeVideos,
  fetchMyYouTubePlaylists,
  fetchSubscriptionsRecentVideos,
  fetchYouTubePlaylistVideos,
  type YouTubeLibraryVideo,
  type YouTubePlaylistSummary,
} from "@/lib/youtubeApi";

type LibraryTab = "subscriptions" | "liked" | "playlists";

interface YouTubeLibraryPanelProps {
  onSelectVideo: (videoId: string) => void;
}

export function YouTubeLibraryPanel({
  onSelectVideo,
}: YouTubeLibraryPanelProps) {
  const { user, youtubeAccessToken, connectYouTube, clearYouTubeToken } = useAuth();

  const [tab, setTab] = useState<LibraryTab>("subscriptions");
  const [subsVideos, setSubsVideos] = useState<YouTubeLibraryVideo[]>([]);
  const [likedVideos, setLikedVideos] = useState<YouTubeLibraryVideo[]>([]);
  const [playlists, setPlaylists] = useState<YouTubePlaylistSummary[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] =
    useState<YouTubePlaylistSummary | null>(null);
  const [playlistVideos, setPlaylistVideos] = useState<YouTubeLibraryVideo[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncingLiked, setSyncingLiked] = useState(false);
  const [likedSyncMsg, setLikedSyncMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSyncLikedToVault = async () => {
    if (!user || likedVideos.length === 0 || syncingLiked) return;
    setSyncingLiked(true);
    setLikedSyncMsg(null);
    setErrorMsg(null);
    try {
      const res = await importTakeoutEntriesToFirestore({
        uid: user.uid,
        maxEntries: 0,
        entries: likedVideos.map((v) => ({
          videoId: v.videoId,
          title: v.title,
          authorName: v.channelTitle || "YouTube",
          watchedAt: v.publishedAt ? new Date(v.publishedAt) : new Date(),
        })),
      });
      setLikedSyncMsg(
        `Synced ${res.importedCount} liked videos to Vault (${res.skippedDuplicates} already present).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not sync liked videos."
      );
    } finally {
      setSyncingLiked(false);
    }
  };

  const loadTab = async (targetTab: LibraryTab, token: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (targetTab === "subscriptions") {
        const items = await fetchSubscriptionsRecentVideos(token);
        setSubsVideos(items);
      } else if (targetTab === "liked") {
        const items = await fetchLikedYouTubeVideos(token);
        setLikedVideos(items);
      } else {
        const lists = await fetchMyYouTubePlaylists(token);
        setPlaylists(lists);
      }
    } catch (err: unknown) {
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status: number }).status)
          : 0;
      if (status === 401) {
        clearYouTubeToken();
        setErrorMsg("YouTube session expired. Click Reconnect YouTube to refresh.");
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Could not fetch YouTube library data."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user || !youtubeAccessToken) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadTab(tab, youtubeAccessToken);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, youtubeAccessToken, tab]);

  const handleConnect = async () => {
    setErrorMsg(null);
    const token = await connectYouTube();
    if (token) {
      void loadTab(tab, token);
    }
  };

  const handleOpenPlaylist = async (pl: YouTubePlaylistSummary) => {
    if (!youtubeAccessToken) return;
    setSelectedPlaylist(pl);
    setLoading(true);
    setErrorMsg(null);
    try {
      const vids = await fetchYouTubePlaylistVideos(youtubeAccessToken, pl.id);
      setPlaylistVideos(vids);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load playlist videos."
      );
    } finally {
      setLoading(false);
    }
  };

  if (!user) return null;

  return (
    <section className="space-y-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/55 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clapperboard className="h-4 w-4 text-purple-400" />
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              My YouTube Library
            </h3>
            <p className="text-[11px] text-zinc-500">
              Browse Subscriptions, Liked Videos &amp; Playlists without pasting links
            </p>
          </div>
        </div>

        {youtubeAccessToken ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadTab(tab, youtubeAccessToken)}
            className="inline-flex items-center gap-1 rounded-xl border border-zinc-700/80 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            <span>Sync</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleConnect}
            className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-purple-500"
          >
            <Clapperboard className="h-3.5 w-3.5" />
            <span>Connect YouTube</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <span>{errorMsg}</span>
          {!youtubeAccessToken && (
            <button
              type="button"
              onClick={handleConnect}
              className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950"
            >
              Reconnect YouTube
            </button>
          )}
        </div>
      )}

      {!youtubeAccessToken ? (
        <p className="text-xs text-zinc-400">
          Authorize read-only YouTube access once to pull your subscribed channel
          uploads, liked videos, and playlists directly into Showly.
        </p>
      ) : (
        <>
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: "subscriptions", label: "Subscriptions", Icon: Tv },
                { id: "liked", label: "Liked", Icon: ThumbsUp },
                { id: "playlists", label: "Playlists", Icon: ListVideo },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSelectedPlaylist(null);
                    setTab(id);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                    active
                      ? "border-zinc-600 bg-zinc-100 text-zinc-950"
                      : "border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{label}</span>
                </button>
              );
            })}
            {tab === "liked" && likedVideos.length > 0 && (
              <button
                type="button"
                disabled={syncingLiked}
                onClick={() => void handleSyncLikedToVault()}
                className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-purple-500/40 bg-purple-600/20 px-3 py-1 text-[11px] font-semibold text-purple-200 transition hover:bg-purple-600/30 disabled:opacity-50"
              >
                <FolderSync className="h-3 w-3" />
                <span>{syncingLiked ? "Syncing..." : "Sync Liked to Vault"}</span>
              </button>
            )}
          </div>

          {likedSyncMsg && (
            <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              {likedSyncMsg}
            </p>
          )}

          {loading ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-16 animate-pulse rounded-xl border border-zinc-800 bg-zinc-950/70"
                />
              ))}
            </div>
          ) : tab === "playlists" && !selectedPlaylist ? (
            playlists.length === 0 ? (
              <p className="py-4 text-center text-xs text-zinc-500">
                No playlists found on this YouTube account.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => void handleOpenPlaylist(pl)}
                    className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/75 p-2.5 text-left transition hover:border-zinc-700 hover:bg-zinc-900"
                  >
                    {pl.thumbnailUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={pl.thumbnailUrl}
                        alt={pl.title}
                        className="h-12 w-20 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-20 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-zinc-500">
                        <ListVideo className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-xs font-semibold text-zinc-100">
                        {pl.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-zinc-500">
                        {pl.itemCount} videos
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )
          ) : (
            <div className="space-y-2">
              {tab === "playlists" && selectedPlaylist && (
                <button
                  type="button"
                  onClick={() => setSelectedPlaylist(null)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-purple-400 hover:text-purple-300"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Back to Playlists ({selectedPlaylist.title})</span>
                </button>
              )}

              {(() => {
                const list =
                  tab === "subscriptions"
                    ? subsVideos
                    : tab === "liked"
                      ? likedVideos
                      : playlistVideos;

                if (list.length === 0) {
                  return (
                    <p className="py-4 text-center text-xs text-zinc-500">
                      No videos found here yet.
                    </p>
                  );
                }

                return (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {list.map((v) => (
                      <button
                        key={v.videoId}
                        type="button"
                        onClick={() => onSelectVideo(v.videoId)}
                        className="group flex items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/75 p-2 text-left transition hover:border-purple-500/40 hover:bg-zinc-900"
                      >
                        <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-zinc-900">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={v.thumbnailUrl}
                            alt={v.title}
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white">
                            <Play className="h-2.5 w-2.5 fill-white" />
                          </div>
                        </div>
                        <div className="min-w-0">
                          <p className="line-clamp-2 text-xs font-semibold text-zinc-100 group-hover:text-purple-300">
                            {v.title}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                            {v.channelTitle}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                );
              })()}
            </div>
          )}
        </>
      )}
    </section>
  );
}
