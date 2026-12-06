"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  Globe,
  Hash,
  Lock,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import type {
  TagScope,
  TagVoteValue,
  UserVideoTag,
  VideoTag,
} from "@/types";

type ActiveTab = "mine" | "following" | "community";

interface CategoryTagsSectionProps {
  isSignedIn: boolean;
  myTags: UserVideoTag[];
  followingTags: UserVideoTag[];
  communityTags: VideoTag[];
  myVotes: Record<string, TagVoteValue>;
  votingSlug: string | null;
  onOpenMarkModal: () => void;
  onRemoveMyTag: (categorySlug: string) => Promise<void>;
  onVoteTag: (categorySlug: string, vote: TagVoteValue) => Promise<void>;
}

const SCOPE_META: Record<TagScope, { label: string; Icon: typeof Lock }> = {
  personal: { label: "Personal", Icon: Lock },
  followers: { label: "Followers", Icon: Users },
  community: { label: "Community", Icon: Globe },
};

export function CategoryTagsSection({
  isSignedIn,
  myTags,
  followingTags,
  communityTags,
  myVotes,
  votingSlug,
  onOpenMarkModal,
  onRemoveMyTag,
  onVoteTag,
}: CategoryTagsSectionProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>("mine");
  const [showLowConfidence, setShowLowConfidence] = useState(false);

  const { visibleCommunityTags, lowConfidenceTags } = useMemo(() => {
    const sorted = [...communityTags].sort((a, b) => b.netScore - a.netScore);
    return {
      visibleCommunityTags: sorted.filter((t) => t.netScore > -3),
      lowConfidenceTags: sorted.filter((t) => t.netScore <= -3),
    };
  }, [communityTags]);

  const renderCommunityTagRow = (tag: VideoTag) => {
    const myVote = myVotes[tag.categorySlug] || null;
    const isBusy = votingSlug === tag.categorySlug;

    return (
      <div
        key={tag.id}
        className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/90 bg-zinc-950/70 px-3 py-2.5"
      >
        <div className="min-w-0">
          <Link
            href={`/c/${tag.categorySlug}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-100 transition hover:text-purple-300"
          >
            <Hash className="h-3 w-3 text-purple-400" />
            <span className="truncate">{tag.categoryLabel}</span>
          </Link>
          <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
            c/{tag.categorySlug} &bull; {tag.tagCount}{" "}
            {tag.tagCount === 1 ? "person marked" : "people marked"}
          </p>
        </div>

        <div
          className="flex shrink-0 items-center gap-1.5"
          title="Vote to keep category tags accurate—not personal!"
        >
          <span className="hidden text-[10px] text-zinc-500 sm:inline">
            Accurate?
          </span>
          <div className="inline-flex items-center rounded-lg border border-zinc-800 bg-zinc-900 p-0.5">
            <button
              type="button"
              disabled={!isSignedIn || isBusy}
              onClick={() => onVoteTag(tag.categorySlug, 1)}
              aria-label={`Mark ${tag.categoryLabel} accurate`}
              className={`rounded-md p-1 transition disabled:cursor-not-allowed disabled:opacity-50 ${
                myVote === 1
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
              }`}
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[1.5rem] px-1 text-center text-xs font-semibold tabular-nums text-zinc-200">
              {tag.netScore}
            </span>
            <button
              type="button"
              disabled={!isSignedIn || isBusy}
              onClick={() => onVoteTag(tag.categorySlug, -1)}
              aria-label={`Mark ${tag.categoryLabel} inaccurate`}
              className={`rounded-md p-1 transition disabled:cursor-not-allowed disabled:opacity-50 ${
                myVote === -1
                  ? "bg-amber-500/20 text-amber-300"
                  : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
              }`}
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section className="space-y-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/55 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-zinc-100">
            Categories &amp; Tags
          </h3>
          <p className="text-[11px] text-zinc-500">
            Subreddit-style topics for memory recall &amp; discovery
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenMarkModal}
          disabled={!isSignedIn}
          className="inline-flex items-center gap-1 rounded-xl border border-purple-500/40 bg-purple-500/15 px-3 py-1.5 text-xs font-semibold text-purple-200 transition hover:bg-purple-500/25 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Mark Category</span>
        </button>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5">
        {(
          [
            { id: "mine", label: `Mine (${myTags.length})` },
            { id: "following", label: `Following (${followingTags.length})` },
            { id: "community", label: `Community (${communityTags.length})` },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                active
                  ? "border-zinc-600 bg-zinc-100 text-zinc-950"
                  : "border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "mine" && (
        <div className="space-y-2">
          {myTags.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 px-3 py-4 text-center text-xs text-zinc-500">
              {isSignedIn
                ? "You haven't marked any category for this video yet."
                : "Sign in with Google to bookmark videos into categories."}
            </div>
          ) : (
            myTags.map((tag) => {
              const meta = SCOPE_META[tag.scope];
              const ScopeIcon = meta.Icon;
              return (
                <div
                  key={tag.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-zinc-800/90 bg-zinc-950/70 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/c/${tag.categorySlug}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-100 transition hover:text-purple-300"
                      >
                        <Hash className="h-3 w-3 text-purple-400" />
                        <span>{tag.categoryLabel}</span>
                      </Link>
                      <span className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-400">
                        <ScopeIcon className="h-2.5 w-2.5" />
                        {meta.label}
                      </span>
                    </div>
                    {tag.shortNote && (
                      <p className="mt-1 text-xs text-zinc-300">
                        &ldquo;{tag.shortNote}&rdquo;
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onRemoveMyTag(tag.categorySlug)}
                    aria-label={`Remove ${tag.categoryLabel}`}
                    className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-purple-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {activeTab === "following" && (
        <div className="space-y-2">
          {followingTags.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 px-3 py-4 text-center text-xs text-zinc-500">
              {isSignedIn
                ? "No people you follow have marked this video yet."
                : "Sign in to see categories marked by people you follow."}
            </div>
          ) : (
            followingTags.map((tag) => (
              <div
                key={tag.id}
                className="rounded-xl border border-zinc-800/90 bg-zinc-950/70 px-3 py-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link
                    href={`/c/${tag.categorySlug}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-100 transition hover:text-purple-300"
                  >
                    <Hash className="h-3 w-3 text-purple-400" />
                    <span>{tag.categoryLabel}</span>
                  </Link>
                  <span className="text-[11px] font-medium text-zinc-400">
                    {tag.authorHandle}
                  </span>
                </div>
                {tag.shortNote && (
                  <p className="mt-1 text-xs text-zinc-300">
                    &ldquo;{tag.shortNote}&rdquo;
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === "community" && (
        <div className="space-y-2">
          {communityTags.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 px-3 py-4 text-center text-xs text-zinc-500">
              {isSignedIn
                ? "No community category tags yet. Mark one with Community scope to start!"
                : "Sign in to view and vote on community category tags."}
            </div>
          ) : (
            <>
              {visibleCommunityTags.map(renderCommunityTagRow)}

              {lowConfidenceTags.length > 0 && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowLowConfidence((prev) => !prev)}
                    className="text-xs font-medium text-zinc-500 underline decoration-zinc-700 underline-offset-2 transition hover:text-zinc-300"
                  >
                    {showLowConfidence
                      ? "Hide low-confidence tags"
                      : `Low-confidence tags (${lowConfidenceTags.length})`}
                  </button>

                  {showLowConfidence && (
                    <div className="mt-2 space-y-2 opacity-75">
                      {lowConfidenceTags.map(renderCommunityTagRow)}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
