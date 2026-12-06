"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ExternalLink,
  History,
  MessageSquareText,
  PlayCircle,
  Sparkles,
  Star,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { CategoryTagsSection } from "@/components/CategoryTagsSection";
import { MarkCategoryModal } from "@/components/MarkCategoryModal";
import { NotesSection } from "@/components/NotesSection";
import { PrivacyRemarkBadge } from "@/components/PrivacyRemarkBadge";
import { RatingControl } from "@/components/RatingControl";
import { TopSearchBar } from "@/components/TopSearchBar";
import { WatchHistoryBar } from "@/components/WatchHistoryBar";
import { YouTubeLibraryPanel } from "@/components/YouTubeLibraryPanel";
import {
  YouTubePlayer,
  preloadYouTubeIframeAPI,
} from "@/components/YouTubePlayer";
import {
  CURATED_CATEGORIES,
  createCategoryIfNew,
  fetchAllCategories,
} from "@/lib/categories";
import {
  addVideoNote,
  clearUserRating,
  deleteVideoNote,
  fetchRecentWatchedVideos,
  fetchUserRating,
  fetchVideoNotes,
  fetchWatchLogs,
  getOrFetchVideoMetadata,
  logWatchEntry,
  saveUserRating,
  updateWatchLogSharing,
} from "@/lib/firestore";
import {
  fetchFriendsNotesForVideo,
  fetchFriendsRatingsForVideo,
  type FriendVideoNote,
  type FriendVideoRating,
} from "@/lib/social";
import {
  fetchCommunityTagsForVideo,
  fetchFollowingVideoTagsForVideo,
  fetchMyTagVotesForVideo,
  fetchMyVideoTagsForVideo,
  markVideoCategory,
  removeUserVideoTag,
  voteOnVideoTag,
} from "@/lib/tags";
import {
  extractVideoIdFromSearchParams,
  extractYouTubeVideoId,
  getYouTubeWatchUrl,
} from "@/lib/youtube";
import type {
  Category,
  NoteVisibility,
  TagScope,
  TagVoteValue,
  UserVideoTag,
  VideoMetadata,
  VideoNote,
  VideoTag,
  WatchLog,
} from "@/types";

const SAMPLE_VIDEOS = [
  {
    id: "dQw4w9WgXcQ",
    label: "Sample Music Video",
  },
  {
    id: "aircAruvnKk",
    label: "3Blue1Brown Neural Networks",
  },
];

function ShowlyHomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, profile, profileLoaded, isConfigured, signInWithGoogle, authError } =
    useAuth();

  const videoId = extractVideoIdFromSearchParams(searchParams);
  const [urlError, setUrlError] = useState<string | null>(null);

  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);

  const [watchLogs, setWatchLogs] = useState<WatchLog[]>([]);
  const [sessionState, setSessionState] = useState<{
    videoId: string | null;
    seconds: number;
    logged: boolean;
  }>({ videoId: null, seconds: 0, logged: false });

  const [ratingScore, setRatingScore] = useState<number | null>(null);
  const [savingRating, setSavingRating] = useState(false);

  const [notes, setNotes] = useState<VideoNote[]>([]);
  const [savingNote, setSavingNote] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);

  const [currentPlaybackSec, setCurrentPlaybackSec] = useState<number | null>(null);
  const [seekTargetSec, setSeekTargetSec] = useState<number | null>(null);

  const [recentVideos, setRecentVideos] = useState<VideoMetadata[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);

  const [categories, setCategories] = useState<Category[]>(CURATED_CATEGORIES);
  const [myVideoTags, setMyVideoTags] = useState<UserVideoTag[]>([]);
  const [followingVideoTags, setFollowingVideoTags] = useState<UserVideoTag[]>([]);
  const [communityTags, setCommunityTags] = useState<VideoTag[]>([]);
  const [myTagVotes, setMyTagVotes] = useState<Record<string, TagVoteValue>>({});
  const [friendRatings, setFriendRatings] = useState<FriendVideoRating[]>([]);
  const [friendNotes, setFriendNotes] = useState<FriendVideoNote[]>([]);
  const [markModalOpen, setMarkModalOpen] = useState(false);
  const [savingTag, setSavingTag] = useState(false);
  const [votingSlug, setVotingSlug] = useState<string | null>(null);

  const notesRef = useRef<HTMLDivElement | null>(null);

  // Preload YouTube IFrame API script & curated categories on mount
  useEffect(() => {
    preloadYouTubeIframeAPI();
    let cancelled = false;
    fetchAllCategories(Boolean(user))
      .then((cats) => {
        if (!cancelled) setCategories(cats);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Load recent watched videos when user signs in
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchRecentWatchedVideos(user.uid)
      .then((items) => {
        if (!cancelled) setRecentVideos(items);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Load video metadata & user-specific Firestore records whenever videoId or user changes
  useEffect(() => {
    if (!videoId) return;

    let cancelled = false;

    getOrFetchVideoMetadata(videoId, Boolean(user)).then((meta) => {
      if (!cancelled) setMetadata(meta);
    });

    if (!user) {
      return () => {
        cancelled = true;
      };
    }

    const onErr = (err: unknown) => {
      if (!cancelled) {
        setActionError(
          err instanceof Error
            ? err.message
            : "Could not load your Firestore data for this video."
        );
      }
    };

    // Fire each query independently so fast sections render immediately
    fetchWatchLogs(user.uid, videoId)
      .then((logs) => {
        if (!cancelled) setWatchLogs(logs);
      })
      .catch(onErr);

    fetchUserRating(user.uid, videoId)
      .then((rating) => {
        if (!cancelled) setRatingScore(rating ? rating.score : null);
      })
      .catch(onErr);

    fetchVideoNotes(user.uid, videoId)
      .then((loadedNotes) => {
        if (!cancelled) setNotes(loadedNotes);
      })
      .catch(onErr);

    fetchMyVideoTagsForVideo(user.uid, videoId)
      .then((myTags) => {
        if (!cancelled) setMyVideoTags(myTags);
      })
      .catch(onErr);

    fetchFollowingVideoTagsForVideo(user.uid, videoId)
      .then((followingTags) => {
        if (!cancelled) setFollowingVideoTags(followingTags);
      })
      .catch(() => {});

    fetchCommunityTagsForVideo(videoId)
      .then((commTags) => {
        if (!cancelled) setCommunityTags(commTags);
      })
      .catch(() => {});

    fetchMyTagVotesForVideo(user.uid, videoId)
      .then((votesMap) => {
        if (!cancelled) setMyTagVotes(votesMap);
      })
      .catch(() => {});

    fetchFriendsRatingsForVideo(user.uid, videoId)
      .then((fRatings) => {
        if (!cancelled) setFriendRatings(fRatings);
      })
      .catch(() => {});

    fetchFriendsNotesForVideo(user.uid, videoId)
      .then((fNotes) => {
        if (!cancelled) setFriendNotes(fNotes);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [videoId, user]);

  const activeMetadata = videoId && metadata?.videoId === videoId ? metadata : null;
  const loadingMeta = Boolean(videoId && !activeMetadata);
  const activeLogs = user && videoId ? watchLogs : [];
  const activeRatingScore = user && videoId ? ratingScore : null;
  const activeNotes = user && videoId ? notes : [];
  const activeMyTags = user && videoId ? myVideoTags : [];
  const activeFollowingTags = user && videoId ? followingVideoTags : [];
  const activeCommunityTags = user && videoId ? communityTags : [];
  const activeMyTagVotes = user && videoId ? myTagVotes : {};
  const activeFriendRatings = user && videoId ? friendRatings : [];
  const activeFriendNotes = user && videoId ? friendNotes : [];
  const activeRecentVideos = user ? recentVideos : [];
  const sessionSeconds = sessionState.videoId === videoId ? sessionState.seconds : 0;
  const sessionLogged = sessionState.videoId === videoId ? sessionState.logged : false;

  const handleLoadUrl = (rawInput: string) => {
    const parsedId = extractYouTubeVideoId(rawInput);
    if (!parsedId) {
      setUrlError("Could not find a valid 11-character YouTube video ID in that link.");
      return;
    }
    setUrlError(null);
    setActionError(null);
    setCurrentPlaybackSec(null);
    router.replace(`/?v=${parsedId}`, { scroll: false });
  };

  const handleWatchThresholdReached = useCallback(async () => {
    if (!user || !videoId) return;
    try {
      const shareWithFollowers = Boolean(
        profile && profile.privacyMode !== "private" && profile.shareWatchHistory
      );
      const created = await logWatchEntry(user.uid, videoId, shareWithFollowers);
      if (created) {
        setWatchLogs((prev) => [created, ...prev]);
        fetchRecentWatchedVideos(user.uid)
          .then(setRecentVideos)
          .catch(() => {});
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to save automatic watch log."
      );
    }
  }, [user, videoId, profile]);

  const handleToggleShareLog = async (logId: string, nextShared: boolean) => {
    if (!user) return;
    setActionError(null);
    try {
      await updateWatchLogSharing(logId, nextShared);
      setWatchLogs((prev) =>
        prev.map((l) =>
          l.id === logId ? { ...l, isSharedWithFollowers: nextShared } : l
        )
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update watch log privacy."
      );
    }
  };

  const handleSessionSecondsChange = useCallback(
    (seconds: number, logged: boolean) => {
      setSessionState({ videoId, seconds, logged });
    },
    [videoId]
  );

  const handleSelectRating = async (score: number) => {
    if (!user || !videoId) return;
    setSavingRating(true);
    setActionError(null);
    try {
      const saved = await saveUserRating(user.uid, videoId, score);
      if (saved) setRatingScore(saved.score);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to save rating.");
    } finally {
      setSavingRating(false);
    }
  };

  const handleClearRating = async () => {
    if (!user || !videoId) return;
    setSavingRating(true);
    setActionError(null);
    try {
      await clearUserRating(user.uid, videoId);
      setRatingScore(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to clear rating.");
    } finally {
      setSavingRating(false);
    }
  };

  const handleAddNote = async (params: {
    content: string;
    visibility: NoteVisibility;
    videoTimestampSec: number | null;
  }) => {
    if (!user || !videoId) return;
    setSavingNote(true);
    setActionError(null);
    try {
      const created = await addVideoNote({
        userId: user.uid,
        videoId,
        content: params.content,
        visibility: params.visibility,
        videoTimestampSec: params.videoTimestampSec,
        ratingSnapshot: activeRatingScore,
      });
      if (created) {
        setNotes((prev) => [created, ...prev]);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to save note.");
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!user) return;
    setActionError(null);
    try {
      await deleteVideoNote(noteId);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to delete note.");
    }
  };

  const handleOpenMyNotes = () => {
    setComposerOpen(true);
    setTimeout(() => {
      notesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  const refreshVideoTagData = useCallback(async () => {
    if (!user || !videoId) return;
    const [myTags, commTags, votesMap] = await Promise.all([
      fetchMyVideoTagsForVideo(user.uid, videoId),
      fetchCommunityTagsForVideo(videoId),
      fetchMyTagVotesForVideo(user.uid, videoId),
    ]);
    setMyVideoTags(myTags);
    setCommunityTags(commTags);
    setMyTagVotes(votesMap);
  }, [user, videoId]);

  const handleCreateCategory = async (label: string, description?: string) => {
    if (!user) throw new Error("Sign in to create categories.");
    const created = await createCategoryIfNew({
      label,
      description,
      createdBy: user.uid,
    });
    setCategories((prev) => {
      if (prev.some((c) => c.slug === created.slug)) return prev;
      return [...prev, created];
    });
    return created;
  };

  const handleSubmitCategoryTag = async (params: {
    category: Category;
    scope: TagScope;
    shortNote: string;
  }) => {
    if (!user || !videoId) return;
    setSavingTag(true);
    setActionError(null);
    try {
      await markVideoCategory({
        uid: user.uid,
        videoId,
        categorySlug: params.category.slug,
        categoryLabel: params.category.label,
        scope: params.scope,
        shortNote: params.shortNote,
      });
      await refreshVideoTagData();
    } finally {
      setSavingTag(false);
    }
  };

  const handleRemoveMyTag = async (categorySlug: string) => {
    if (!user || !videoId) return;
    setActionError(null);
    try {
      await removeUserVideoTag({
        uid: user.uid,
        videoId,
        categorySlug,
      });
      await refreshVideoTagData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to remove tag.");
    }
  };

  const handleVoteTag = async (categorySlug: string, desiredVote: TagVoteValue) => {
    if (!user || !videoId) return;
    setVotingSlug(categorySlug);
    setActionError(null);
    try {
      const { myVote, updatedTag } = await voteOnVideoTag({
        uid: user.uid,
        videoId,
        categorySlug,
        desiredVote,
      });
      setMyTagVotes((prev) => {
        const next = { ...prev };
        if (myVote === null) {
          delete next[categorySlug];
        } else {
          next[categorySlug] = myVote;
        }
        return next;
      });
      if (updatedTag) {
        setCommunityTags((prev) =>
          prev
            .map((t) => (t.categorySlug === categorySlug ? updatedTag : t))
            .sort((a, b) => b.netScore - a.netScore)
        );
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to record accuracy vote.");
    } finally {
      setVotingSlug(null);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 pb-24">
      <TopSearchBar
        key={videoId || "empty"}
        onSubmitUrl={handleLoadUrl}
        initialValue={videoId ? getYouTubeWatchUrl(videoId) : ""}
        errorMsg={urlError}
      />

      <main className="mx-auto max-w-2xl space-y-4 px-3.5 pt-4 sm:px-5">
        {!isConfigured && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              <p className="font-semibold text-amber-100">
                Firebase keys not configured yet
              </p>
              <p className="mt-0.5 text-amber-200/80">
                You can load and watch YouTube videos right now. To enable Google Sign-In,
                watch history, ratings, and notes, copy your Firebase Web App keys into{" "}
                <code className="rounded bg-black/40 px-1 py-0.5 font-mono text-[11px]">
                  .env.local
                </code>{" "}
                and restart the dev server.
              </p>
            </div>
          </div>
        )}

        {isConfigured && !user && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/75 p-3.5">
            <div className="text-xs">
              <p className="font-semibold text-zinc-100">Sign in to unlock your log</p>
              <p className="mt-0.5 text-zinc-400">
                Save 30s watch timestamps, personal 0–10 ratings, and notes in Firestore.
              </p>
            </div>
            <button
              type="button"
              onClick={signInWithGoogle}
              className="shrink-0 rounded-xl bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white"
            >
              Sign In with Google
            </button>
          </div>
        )}

        {user && profileLoaded && !profile && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-purple-500/30 bg-purple-500/10 p-3.5">
            <div className="flex items-start gap-2.5 text-xs">
              <UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-purple-400" />
              <div>
                <p className="font-semibold text-zinc-100">
                  Claim your @username &amp; privacy settings
                </p>
                <p className="mt-0.5 text-zinc-300/80">
                  Set up your profile to follow friends and control who sees your activity.
                </p>
              </div>
            </div>
            <Link
              href="/profile"
              className="shrink-0 rounded-xl bg-purple-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-purple-500"
            >
              Set Up Profile
            </Link>
          </div>
        )}

        {(authError || actionError) && (
          <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 px-3.5 py-2.5 text-xs text-purple-300">
            {authError || actionError}
          </div>
        )}

        {videoId ? (
          <div className="space-y-4">
            <YouTubePlayer
              key={videoId}
              videoId={videoId}
              metadata={activeMetadata}
              seekToSec={seekTargetSec}
              onWatchThresholdReached={handleWatchThresholdReached}
              onSessionSecondsChange={handleSessionSecondsChange}
              onPlaybackTimeChange={setCurrentPlaybackSec}
            />

            {/* Video Title & Creator */}
            <div className="space-y-1 px-0.5">
              {loadingMeta ? (
                <div className="space-y-2">
                  <div className="h-5 w-4/5 animate-pulse rounded-md bg-zinc-800" />
                  <div className="h-3.5 w-1/3 animate-pulse rounded-md bg-zinc-900" />
                </div>
              ) : (
                <>
                  <h2 className="text-base font-semibold leading-snug text-zinc-100 sm:text-lg">
                    {activeMetadata?.title || "YouTube Video"}
                  </h2>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{activeMetadata?.authorName || "YouTube"}</span>
                      {profile && (
                        <Link href="/profile" className="transition hover:opacity-80">
                          <PrivacyRemarkBadge
                            privacyMode={profile.privacyMode}
                            selectedCount={profile.selectedViewerUids.length}
                            compact
                          />
                        </Link>
                      )}
                    </div>
                    <a
                      href={getYouTubeWatchUrl(videoId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-zinc-400 transition hover:text-zinc-200"
                    >
                      <span>YouTube</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </>
              )}
            </div>

            {/* Compact Watch History Summary */}
            <WatchHistoryBar
              logs={activeLogs}
              sessionSeconds={sessionSeconds}
              sessionLogged={sessionLogged}
              isSignedIn={Boolean(user)}
              onToggleShareLog={handleToggleShareLog}
            />

            {/* Showly-style Primary Action Row */}
            <div className="flex items-center gap-2.5">
              <RatingControl
                score={activeRatingScore}
                saving={savingRating}
                disabled={!user}
                onSelectScore={handleSelectRating}
                onClearScore={handleClearRating}
              />

              <button
                type="button"
                onClick={handleOpenMyNotes}
                disabled={!user}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-zinc-700/80 bg-zinc-900 px-4 py-2.5 text-sm font-semibold text-zinc-100 transition hover:border-zinc-600 hover:bg-zinc-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <MessageSquareText className="h-4 w-4 text-purple-400" />
                <span>My Notes</span>
              </button>
            </div>

            {/* Friends' Ratings for this video (Feature 2) */}
            {activeFriendRatings.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3.5 py-2.5">
                <span className="text-[11px] font-semibold text-zinc-400">
                  Following rated:
                </span>
                {activeFriendRatings.map((fr) => (
                  <span
                    key={fr.actor.uid}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-200"
                  >
                    <span>@{fr.actor.username}</span>
                    <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                    <span className="font-bold">{fr.score}/10</span>
                  </span>
                ))}
              </div>
            )}

            {/* Phase 3: Subreddit-Style Categories, Bookmarks & Accuracy Voting */}
            <CategoryTagsSection
              isSignedIn={Boolean(user)}
              myTags={activeMyTags}
              followingTags={activeFollowingTags}
              communityTags={activeCommunityTags}
              myVotes={activeMyTagVotes}
              votingSlug={votingSlug}
              onOpenMarkModal={() => setMarkModalOpen(true)}
              onRemoveMyTag={handleRemoveMyTag}
              onVoteTag={handleVoteTag}
            />

            <MarkCategoryModal
              open={markModalOpen}
              onClose={() => setMarkModalOpen(false)}
              categories={categories}
              markedSlugs={activeMyTags.map((t) => t.categorySlug)}
              saving={savingTag}
              onCreateCategory={handleCreateCategory}
              onSubmitTag={handleSubmitCategoryTag}
            />

            {/* Notes Composer + Timeline */}
            <div ref={notesRef} className="pt-1">
              <NotesSection
                notes={activeNotes}
                friendNotes={activeFriendNotes}
                currentPlaybackSec={currentPlaybackSec}
                disabled={!user}
                saving={savingNote}
                composerOpen={composerOpen}
                onToggleComposer={() => setComposerOpen((prev) => !prev)}
                onAddNote={handleAddNote}
                onDeleteNote={handleDeleteNote}
                onSeekToTimestamp={(sec) => {
                  // Trigger seek even if seeking to same timestamp twice
                  setSeekTargetSec(null);
                  requestAnimationFrame(() => setSeekTargetSec(sec));
                }}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-5 pt-2">
            <div className="rounded-3xl border border-zinc-800/90 bg-gradient-to-b from-zinc-900/90 to-zinc-950 p-6 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-600/15 text-purple-400 ring-1 ring-purple-500/30">
                <PlayCircle className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold text-zinc-100">
                Your Personal YouTube Memory Log
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
                Paste any YouTube link above—or install this app on Android and tap{" "}
                <strong className="text-zinc-200">Share</strong> in the YouTube app—to
                track every watch date, keep private 0–10 ratings, and write timestamped
                notes over time.
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {SAMPLE_VIDEOS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleLoadUrl(sample.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700/80 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-purple-500/50 hover:bg-zinc-800"
                  >
                    <Sparkles className="h-3 w-3 text-purple-400" />
                    <span>Try: {sample.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {activeRecentVideos.length > 0 && (
              <section className="space-y-2.5">
                <div className="flex items-center gap-2 px-1">
                  <History className="h-4 w-4 text-zinc-400" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Recently Watched
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {activeRecentVideos.map((item) => (
                    <button
                      key={item.videoId}
                      type="button"
                      onClick={() => handleLoadUrl(item.videoId)}
                      className="flex items-center gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-2.5 text-left transition hover:border-zinc-700 hover:bg-zinc-900"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        className="h-14 w-24 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-xs font-semibold text-zinc-100">
                          {item.title}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                          {item.authorName}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <YouTubeLibraryPanel onSelectVideo={(vid) => handleLoadUrl(vid)} />
          </div>
        )}
      </main>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-xs text-zinc-500">
          Loading Showly for YouTube...
        </div>
      }
    >
      <ShowlyHomeContent />
    </Suspense>
  );
}
