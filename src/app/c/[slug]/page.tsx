"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronUp,
  Globe,
  Hash,
  Lock,
  Play,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { fetchCategoryBySlug } from "@/lib/categories";
import { getOrFetchVideoMetadata } from "@/lib/firestore";
import {
  fetchCategoryCommunityVideos,
  fetchCategoryFollowingVideos,
  fetchCategoryVaultVideos,
} from "@/lib/tags";
import { getFallbackThumbnailUrl } from "@/lib/youtube";
import type { Category, UserVideoTag, VideoMetadata, VideoTag } from "@/types";

type CategoryFilter = "vault" | "following" | "community";

function CategoryFeedContent() {
  const params = useParams<{ slug: string }>();
  const slug = typeof params?.slug === "string" ? params.slug : "";
  const { user } = useAuth();

  const [category, setCategory] = useState<Category | null>(null);
  const [filter, setFilter] = useState<CategoryFilter>("community");

  const [vaultItems, setVaultItems] = useState<UserVideoTag[]>([]);
  const [followingItems, setFollowingItems] = useState<UserVideoTag[]>([]);
  const [communityItems, setCommunityItems] = useState<VideoTag[]>([]);
  const [metadataMap, setMetadataMap] = useState<Record<string, VideoMetadata>>({});
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [showLowConfidence, setShowLowConfidence] = useState(false);

  const currentKey = user && slug ? `${user.uid}:${slug}` : null;
  const loading = Boolean(currentKey && loadedKey !== currentKey);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    fetchCategoryBySlug(slug).then((cat) => {
      if (!cancelled) {
        setCategory(
          cat || {
            slug,
            label: slug.replace(/-/g, " "),
            description: "",
            isCurated: false,
          }
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (!slug || !user) return;
    const requestKey = `${user.uid}:${slug}`;

    let cancelled = false;

    Promise.all([
      fetchCategoryVaultVideos(user.uid, slug),
      fetchCategoryFollowingVideos(user.uid, slug),
      fetchCategoryCommunityVideos(slug),
    ])
      .then(async ([vault, following, community]) => {
        if (cancelled) return;
        setVaultItems(vault);
        setFollowingItems(following);
        setCommunityItems(community);

        const uniqueVideoIds = Array.from(
          new Set([
            ...vault.map((v) => v.videoId),
            ...following.map((v) => v.videoId),
            ...community.map((v) => v.videoId),
          ])
        );

        const metas = await Promise.all(
          uniqueVideoIds.map((vid) => getOrFetchVideoMetadata(vid, true))
        );
        if (cancelled) return;
        const map: Record<string, VideoMetadata> = {};
        for (const m of metas) {
          map[m.videoId] = m;
        }
        setMetadataMap(map);
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, user]);

  const visibleCommunity = communityItems.filter((t) => t.netScore > -3);
  const lowConfidenceCommunity = communityItems.filter((t) => t.netScore <= -3);

  const renderVideoCard = (opts: {
    key: string;
    videoId: string;
    subtitle: string;
    badge?: string;
    score?: number;
  }) => {
    const meta = metadataMap[opts.videoId];
    const thumb = meta?.thumbnailUrl || getFallbackThumbnailUrl(opts.videoId);
    const title = meta?.title || `YouTube Video (${opts.videoId})`;
    const creator = meta?.authorName || "YouTube";

    return (
      <Link
        key={opts.key}
        href={`/?v=${opts.videoId}`}
        className="group flex gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-3 transition hover:border-zinc-700 hover:bg-zinc-900"
      >
        <div className="relative h-20 w-36 shrink-0 overflow-hidden rounded-xl bg-zinc-950">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={thumb}
            alt={title}
            className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
          />
          <div className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-white">
            <Play className="h-3 w-3 fill-white" />
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
          <div>
            <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-zinc-100 group-hover:text-purple-300 sm:text-sm">
              {title}
            </h3>
            <p className="mt-0.5 truncate text-[11px] text-zinc-500">
              {creator}
            </p>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {opts.badge && (
              <span className="rounded-full border border-zinc-700/80 bg-zinc-950 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                {opts.badge}
              </span>
            )}
            {typeof opts.score === "number" && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                <ChevronUp className="h-3 w-3" />
                {opts.score} accuracy
              </span>
            )}
            <span className="truncate text-[11px] text-zinc-400">
              {opts.subtitle}
            </span>
          </div>
        </div>
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-zinc-950 pb-24">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto max-w-2xl space-y-3 px-3.5 py-3.5 sm:px-5">
          <div className="flex items-start gap-3">
            <Link
              href="/explore"
              aria-label="Back to Explore"
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 transition hover:border-zinc-700 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="flex items-center gap-1 text-base font-semibold text-zinc-100">
                  <Hash className="h-4 w-4 text-purple-400" />
                  <span>{category?.label || slug}</span>
                </h1>
                <span className="rounded-full bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-400">
                  c/{slug}
                </span>
              </div>
              {category?.description && (
                <p className="mt-0.5 text-xs text-zinc-400">
                  {category.description}
                </p>
              )}
            </div>
          </div>

          {/* Top Feed Filter Toggle */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/70 p-1">
            <button
              type="button"
              onClick={() => setFilter("vault")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                filter === "vault"
                  ? "bg-zinc-100 text-zinc-950"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Lock className="h-3 w-3" />
              <span>My Vault</span>
            </button>

            <button
              type="button"
              onClick={() => setFilter("following")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                filter === "following"
                  ? "bg-zinc-100 text-zinc-950"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Users className="h-3 w-3" />
              <span>People I Follow</span>
            </button>

            <button
              type="button"
              onClick={() => setFilter("community")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                filter === "community"
                  ? "bg-zinc-100 text-zinc-950"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Globe className="h-3 w-3" />
              <span>Top Community</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-3 px-3.5 pt-4 sm:px-5">
        {!user ? (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 text-center">
            <p className="text-sm font-medium text-zinc-200">
              Sign in to browse tagged videos
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Your personal Vault, followed creators, and community category feeds
              sync from Firestore once signed in.
            </p>
            <Link
              href="/"
              className="mt-4 inline-flex rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-purple-500"
            >
              Go to Watch &amp; Sign In
            </Link>
          </div>
        ) : loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-24 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/50"
              />
            ))}
          </div>
        ) : filter === "vault" ? (
          vaultItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 px-4 py-8 text-center text-xs text-zinc-400">
              No videos in your Vault under c/{slug} yet. Open any video and click{" "}
              <strong className="text-zinc-200">+ Mark Category</strong>.
            </div>
          ) : (
            <div className="space-y-2.5">
              {vaultItems.map((item) =>
                renderVideoCard({
                  key: item.id,
                  videoId: item.videoId,
                  badge: item.scope,
                  subtitle: item.shortNote || "Saved in your Vault",
                })
              )}
            </div>
          )
        ) : filter === "following" ? (
          followingItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 px-4 py-8 text-center text-xs text-zinc-400">
              No videos marked under c/{slug} by people you follow yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {followingItems.map((item) =>
                renderVideoCard({
                  key: item.id,
                  videoId: item.videoId,
                  badge: item.authorHandle,
                  subtitle: item.shortNote || "Shared with followers",
                })
              )}
            </div>
          )
        ) : communityItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 px-4 py-8 text-center text-xs text-zinc-400">
            No community-tagged videos in c/{slug} yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleCommunity.map((item) =>
              renderVideoCard({
                key: item.id,
                videoId: item.videoId,
                score: item.netScore,
                subtitle: `${item.tagCount} ${
                  item.tagCount === 1 ? "person marked" : "people marked"
                }`,
              })
            )}

            {lowConfidenceCommunity.length > 0 && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowLowConfidence((prev) => !prev)}
                  className="text-xs font-medium text-zinc-500 underline decoration-zinc-700 underline-offset-2 hover:text-zinc-300"
                >
                  {showLowConfidence
                    ? "Hide low-confidence tags"
                    : `Low-confidence tags (${lowConfidenceCommunity.length})`}
                </button>
                {showLowConfidence && (
                  <div className="mt-2 space-y-2.5 opacity-75">
                    {lowConfidenceCommunity.map((item) =>
                      renderVideoCard({
                        key: item.id,
                        videoId: item.videoId,
                        score: item.netScore,
                        subtitle: `${item.tagCount} marked`,
                      })
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function CategoryFeedPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-xs text-zinc-500">
          Loading category...
        </div>
      }
    >
      <CategoryFeedContent />
    </Suspense>
  );
}
