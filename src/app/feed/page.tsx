"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Clock,
  History,
  LogIn,
  MessageSquareText,
  Play,
  RefreshCw,
  Star,
  UserPlus,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { PrivacyRemarkBadge } from "@/components/PrivacyRemarkBadge";
import {
  fetchFollowingAccessStatuses,
  fetchFriendsActivityFeed,
  type FollowingAccessStatus,
} from "@/lib/social";
import { formatPlaybackSeconds } from "@/lib/youtube";
import type { FriendActivityItem, FriendActivityType } from "@/types";

type FeedFilter = "all" | FriendActivityType;

const feedMemoryCache = new Map<string, FriendActivityItem[]>();

function formatRelativeOrDate(date: Date): string {
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(date);
}

export default function FeedPage() {
  const { user, profile, loading: authLoading, isConfigured, signInWithGoogle } =
    useAuth();

  const [items, setItems] = useState<FriendActivityItem[]>(() =>
    user ? feedMemoryCache.get(user.uid) || [] : []
  );
  const [followingStatuses, setFollowingStatuses] = useState<
    FollowingAccessStatus[]
  >([]);
  const [loadedUid, setLoadedUid] = useState<string | null>(() =>
    user && feedMemoryCache.has(user.uid) ? user.uid : null
  );
  const [filter, setFilter] = useState<FeedFilter>("all");
  const [refreshing, setRefreshing] = useState(false);

  const loadingFeed = Boolean(
    user && loadedUid !== user.uid && !feedMemoryCache.has(user.uid)
  );

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const uid = user.uid;

    fetchFriendsActivityFeed(uid)
      .then((list) => {
        if (cancelled) return;
        feedMemoryCache.set(uid, list);
        setItems(list);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadedUid(uid);
      });

    fetchFollowingAccessStatuses(uid)
      .then((statuses) => {
        if (!cancelled) setFollowingStatuses(statuses);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleRefresh = async () => {
    if (!user || refreshing) return;
    setRefreshing(true);
    try {
      const list = await fetchFriendsActivityFeed(user.uid);
      feedMemoryCache.set(user.uid, list);
      setItems(list);
      setLoadedUid(user.uid);
    } finally {
      setRefreshing(false);
    }
  };

  const activeItems = useMemo(() => {
    if (!user) return [];
    if (loadedUid === user.uid) return items;
    return feedMemoryCache.get(user.uid) || items;
  }, [user, loadedUid, items]);

  const filteredItems = useMemo(() => {
    if (filter === "all") return activeItems;
    return activeItems.filter((item) => item.type === filter);
  }, [activeItems, filter]);

  return (
    <div className="min-h-screen bg-zinc-950 pb-24">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto max-w-2xl space-y-3 px-3.5 py-3.5 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-600/20 text-purple-400 ring-1 ring-purple-500/30">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <h1 className="text-sm font-semibold text-zinc-100">
                  Friends&apos; Activity
                </h1>
                <p className="text-[11px] text-zinc-500">
                  Ratings, follower-only notes &amp; shared watches
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {profile && (
                <Link href="/profile" className="hidden sm:inline-flex">
                  <PrivacyRemarkBadge
                    privacyMode={profile.privacyMode}
                    selectedCount={profile.selectedViewerUids.length}
                    compact
                  />
                </Link>
              )}
              {user && (
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  aria-label="Refresh feed"
                  className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                  />
                  <span>Refresh</span>
                </button>
              )}
            </div>
          </div>

          {user && (
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "all", label: `All (${activeItems.length})` },
                  { id: "rating", label: "Ratings" },
                  { id: "note", label: "Notes" },
                  { id: "watch", label: "Watches" },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      active
                        ? "border-zinc-600 bg-zinc-100 text-zinc-950"
                        : "border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-3 px-3.5 pt-4 sm:px-5">
        {authLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-28 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/50"
              />
            ))}
          </div>
        ) : !user ? (
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-6 text-center">
            <Users className="mx-auto mb-2.5 h-7 w-7 text-purple-400" />
            <h2 className="text-base font-semibold text-zinc-100">
              Sign in to see Friends&apos; Activity
            </h2>
            <p className="mx-auto mt-1 max-w-md text-xs text-zinc-400">
              Follow friends by @username to see what YouTube videos they rated,
              reflected on, and shared.
            </p>
            {isConfigured && (
              <button
                type="button"
                onClick={signInWithGoogle}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In with Google</span>
              </button>
            )}
          </div>
        ) : loadingFeed ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-28 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/50"
              />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {followingStatuses.length > 0 && (
              <section className="space-y-2 rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-3.5">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Following Access Remarks ({followingStatuses.length})
                </h2>
                <ul className="space-y-1.5">
                  {followingStatuses.map((st) => (
                    <li
                      key={st.profile.uid}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-semibold text-zinc-200">
                        @{st.profile.username}
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        {st.remark}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {filteredItems.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-zinc-800 bg-zinc-900/30 p-6 text-center">
                <UserPlus className="mx-auto mb-2 h-6 w-6 text-zinc-500" />
                <p className="text-sm font-medium text-zinc-200">
                  {activeItems.length === 0
                    ? "No friend activity yet"
                    : "No activity matches this filter"}
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs text-zinc-500">
                  {activeItems.length === 0
                    ? "Search for friends by @username on your Profile tab. Once they accept your follow request (and share with followers), their ratings, notes, and watches appear here."
                    : "Switch back to All to see other shared updates."}
                </p>
                {activeItems.length === 0 && (
                  <Link
                    href="/profile"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-purple-500"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Find Friends</span>
                  </Link>
                )}
              </div>
            ) : (
              filteredItems.map((item) => {
                const videoTimeLabel = formatPlaybackSeconds(
                  item.videoTimestampSec ?? null
                );
                return (
                  <Link
                    key={item.id}
                    href={`/?v=${item.videoId}`}
                    className="group block space-y-2.5 rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-3.5 transition hover:border-zinc-700 hover:bg-zinc-900"
                  >
                    {/* Actor + Action Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-zinc-100">
                          @{item.actor.username}
                        </span>
                        {item.type === "rating" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            Rated {item.ratingScore}/10
                          </span>
                        )}
                        {item.type === "note" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 px-2 py-0.5 text-[11px] font-semibold text-purple-200">
                            <MessageSquareText className="h-3 w-3" />
                            Shared a note
                          </span>
                        )}
                        {item.type === "watch" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                            <History className="h-3 w-3" />
                            Watched
                          </span>
                        )}
                      </div>

                      <span className="text-[11px] text-zinc-500">
                        {formatRelativeOrDate(item.createdAt)}
                      </span>
                    </div>

                    {/* Note Content (if note) */}
                    {item.type === "note" && item.noteContent && (
                      <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3 py-2 text-xs text-zinc-200">
                        <p className="line-clamp-3 whitespace-pre-wrap leading-relaxed">
                          {item.noteContent}
                        </p>
                        {videoTimeLabel && (
                          <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-zinc-400">
                            <Clock className="h-2.5 w-2.5" />
                            @ {videoTimeLabel}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Video Card Preview */}
                    <div className="flex items-center gap-3">
                      <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-xl bg-zinc-950">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.videoThumbnail}
                          alt={item.videoTitle}
                          className="h-full w-full object-cover transition group-hover:scale-[1.03]"
                        />
                        <div className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white">
                          <Play className="h-2.5 w-2.5 fill-white" />
                        </div>
                      </div>
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-xs font-semibold text-zinc-100 group-hover:text-purple-300">
                          {item.videoTitle}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                          {item.videoAuthor}
                        </p>
                      </div>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        )}
      </main>
    </div>
  );
}
