"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Clock,
  Lock,
  LogIn,
  Puzzle,
  Search,
  User,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { PrivacyRemarkBadge } from "@/components/PrivacyRemarkBadge";
import {
  acceptFollowRequest,
  fetchFollowOverview,
  isValidUsername,
  normalizeUsername,
  removeFollowRelation,
  saveUserProfile,
  searchUsersByUsername,
  sendFollowRequest,
} from "@/lib/social";
import type { FollowRelation, UserPrivacyMode, UserProfile } from "@/types";

const PRIVACY_MODES: {
  value: UserPrivacyMode;
  label: string;
  desc: string;
  Icon: typeof Users;
}[] = [
  {
    value: "all_followers",
    label: "All Followers",
    desc: "Any accepted follower sees your ratings, follower-only notes, and shared watches.",
    Icon: Users,
  },
  {
    value: "selected_only",
    label: "Selected Only",
    desc: "Only specific followers you pick below can see your activity.",
    Icon: UserCheck,
  },
  {
    value: "private",
    label: "Private",
    desc: "Everything stays private to you; nothing appears in Friends' Feed.",
    Icon: Lock,
  },
];

export default function ProfilePage() {
  const {
    user,
    profile,
    loading: authLoading,
    isConfigured,
    signInWithGoogle,
    syncDesktopExtension,
    setProfileState,
  } = useAuth();
  const [extNotice, setExtNotice] = useState<string | null>(null);

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [privacyMode, setPrivacyMode] = useState<UserPrivacyMode>("all_followers");
  const [selectedViewerUids, setSelectedViewerUids] = useState<string[]>([]);
  const [shareWatchHistory, setShareWatchHistory] = useState(true);
  const [hydratedProfileUid, setHydratedProfileUid] = useState<string | null>(null);

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [following, setFollowing] = useState<FollowRelation[]>([]);
  const [followers, setFollowers] = useState<FollowRelation[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FollowRelation[]>([]);
  const [socialBusyId, setSocialBusyId] = useState<string | null>(null);

  const [userSearch, setUserSearch] = useState("");
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  // Sync form state once when user/profile loads
  useEffect(() => {
    if (!user) return;
    if (hydratedProfileUid === user.uid && !profile) return;

    const timer = setTimeout(() => {
      if (profile) {
        setUsername(profile.username);
        setDisplayName(profile.displayName);
        setPrivacyMode(profile.privacyMode);
        setSelectedViewerUids(profile.selectedViewerUids);
        setShareWatchHistory(profile.shareWatchHistory);
      } else {
        setDisplayName(user.displayName || "");
        setUsername(normalizeUsername(user.displayName || user.email?.split("@")[0] || ""));
      }
      setHydratedProfileUid(user.uid);
    }, 0);

    return () => clearTimeout(timer);
  }, [user, profile, hydratedProfileUid]);

  const loadFollowData = useCallback(async (uid: string) => {
    try {
      const overview = await fetchFollowOverview(uid);
      setFollowing(overview.following);
      setFollowers(overview.followers);
      setIncomingRequests(overview.incomingRequests);
    } catch {
      // Non-fatal if rules/network error occurs
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchFollowOverview(user.uid)
      .then((overview) => {
        if (cancelled) return;
        setFollowing(overview.following);
        setFollowers(overview.followers);
        setIncomingRequests(overview.incomingRequests);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const trimmed = normalizeUsername(userSearch);
    if (!trimmed) return;

    const timer = setTimeout(() => {
      setSearchingUsers(true);
      searchUsersByUsername(trimmed, user.uid)
        .then(setSearchResults)
        .catch(() => {})
        .finally(() => setSearchingUsers(false));
    }, 200);

    return () => clearTimeout(timer);
  }, [userSearch, user]);

  const activeResults = normalizeUsername(userSearch) ? searchResults : [];
  const normalizedPreview = normalizeUsername(username);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || savingProfile) return;
    setSavingProfile(true);
    setProfileError(null);
    setProfileNotice(null);

    try {
      const saved = await saveUserProfile({
        uid: user.uid,
        username: normalizedPreview,
        displayName: displayName || user.displayName || normalizedPreview,
        photoURL: user.photoURL || "",
        privacyMode,
        selectedViewerUids,
        shareWatchHistory,
      });
      setProfileState(saved);
      setProfileNotice("Profile & privacy settings saved.");
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Failed to save profile."
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const toggleSelectedViewer = (uid: string) => {
    setSelectedViewerUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSendFollow = async (targetUid: string) => {
    if (!user) return;
    setSocialBusyId(targetUid);
    setProfileError(null);
    try {
      await sendFollowRequest(user.uid, targetUid);
      await loadFollowData(user.uid);
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Failed to send follow request."
      );
    } finally {
      setSocialBusyId(null);
    }
  };

  const handleAcceptRequest = async (followerId: string) => {
    if (!user) return;
    setSocialBusyId(followerId);
    setProfileError(null);
    try {
      await acceptFollowRequest(followerId, user.uid);
      await loadFollowData(user.uid);
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Failed to accept follow request."
      );
    } finally {
      setSocialBusyId(null);
    }
  };

  const handleRemoveRelation = async (followerId: string, followingId: string) => {
    if (!user) return;
    const key = `${followerId}_${followingId}`;
    setSocialBusyId(key);
    setProfileError(null);
    try {
      await removeFollowRelation(followerId, followingId);
      await loadFollowData(user.uid);
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Failed to update follow relation."
      );
    } finally {
      setSocialBusyId(null);
    }
  };

  const getOutgoingStatus = (targetUid: string) =>
    following.find((f) => f.followingId === targetUid)?.status || null;

  return (
    <div className="min-h-screen bg-zinc-950 pb-24">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-3.5 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-600/20 text-purple-400 ring-1 ring-purple-500/30">
              <User className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-zinc-100">
                {profile ? `@${profile.username}` : "Profile & Privacy"}
              </h1>
              <p className="text-[11px] text-zinc-500">
                Username identity, followers &amp; sharing controls
              </p>
            </div>
          </div>

          {user && (
            <PrivacyRemarkBadge
              privacyMode={privacyMode}
              selectedCount={selectedViewerUids.length}
              compact
            />
          )}
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-3.5 pt-4 sm:px-5">
        {authLoading ? (
          <div className="h-44 animate-pulse rounded-2xl border border-zinc-800 bg-zinc-900/50" />
        ) : !user ? (
          <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-6 text-center">
            <User className="mx-auto mb-2.5 h-7 w-7 text-purple-400" />
            <h2 className="text-base font-semibold text-zinc-100">
              Sign in to set up your profile
            </h2>
            <p className="mx-auto mt-1 max-w-md text-xs text-zinc-400">
              Claim a unique @username, manage follow requests, and choose who can
              see your ratings, notes, and watch history.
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
        ) : (
          <>
            {/* Profile & Privacy Card */}
            <form
              onSubmit={handleSaveProfile}
              className="space-y-4 rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-100">
                  Identity &amp; Privacy
                </h2>
                <PrivacyRemarkBadge
                  privacyMode={privacyMode}
                  selectedCount={selectedViewerUids.length}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="username-input"
                    className="text-xs font-medium text-zinc-300"
                  >
                    Username
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-2 text-sm text-zinc-500">
                      @
                    </span>
                    <input
                      id="username-input"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="your_handle"
                      maxLength={20}
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2 pl-7 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-purple-500/70 focus:outline-none"
                    />
                  </div>
                  <p className="text-[10px] text-zinc-500">
                    3–20 lowercase letters, numbers, or underscores
                    {normalizedPreview ? ` (saved as @${normalizedPreview})` : ""}
                  </p>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="displayname-input"
                    className="text-xs font-medium text-zinc-300"
                  >
                    Display Name
                  </label>
                  <input
                    id="displayname-input"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    maxLength={60}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-purple-500/70 focus:outline-none"
                  />
                </div>
              </div>

              {/* Per-User Privacy Selector */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-zinc-300">
                  Who can see your activity?
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {PRIVACY_MODES.map((mode) => {
                    const active = privacyMode === mode.value;
                    const Icon = mode.Icon;
                    return (
                      <button
                        key={mode.value}
                        type="button"
                        onClick={() => setPrivacyMode(mode.value)}
                        className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition ${
                          active
                            ? "border-purple-500/70 bg-purple-500/15"
                            : "border-zinc-800 bg-zinc-950/70 hover:border-zinc-700"
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <Icon
                            className={`h-3.5 w-3.5 ${
                              active ? "text-purple-400" : "text-zinc-400"
                            }`}
                          />
                          <span className="text-xs font-semibold text-zinc-100">
                            {mode.label}
                          </span>
                        </div>
                        <p className="text-[11px] leading-snug text-zinc-400">
                          {mode.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Followers Picker */}
              {privacyMode === "selected_only" && (
                <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
                  <p className="text-xs font-semibold text-amber-200">
                    Select Followers Allowed to View ({selectedViewerUids.length})
                  </p>
                  {followers.length === 0 ? (
                    <p className="text-[11px] text-zinc-400">
                      You don&apos;t have any accepted followers yet. Accept follow
                      requests below to grant individual access.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {followers.map((f) => {
                        const checked = selectedViewerUids.includes(f.followerId);
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => toggleSelectedViewer(f.followerId)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                              checked
                                ? "border-amber-400 bg-amber-500/20 text-amber-100"
                                : "border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                            }`}
                          >
                            {checked && <Check className="h-3 w-3" />}
                            <span>
                              @{f.profile?.username || f.followerId.slice(0, 6)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Share Watch History Toggle */}
              <label className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-2.5">
                <div className="text-xs">
                  <p className="font-medium text-zinc-200">
                    Share new 30s watch sessions in Friends&apos; Feed
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {privacyMode === "private"
                      ? "Disabled while your profile is set to Private."
                      : "You can also toggle individual watches inside Watch History."}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={privacyMode !== "private" && shareWatchHistory}
                  disabled={privacyMode === "private"}
                  onChange={(e) => setShareWatchHistory(e.target.checked)}
                  className="h-4 w-4 accent-purple-600"
                />
              </label>

              {profileError && (
                <p className="text-xs text-purple-400" role="alert">
                  {profileError}
                </p>
              )}
              {profileNotice && (
                <p className="text-xs text-emerald-400">{profileNotice}</p>
              )}

              <button
                type="submit"
                disabled={!isValidUsername(normalizedPreview) || savingProfile}
                className="w-full rounded-xl bg-purple-600 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingProfile ? "Saving..." : "Save Profile & Privacy"}
              </button>
            </form>

            {/* Find Friends by @username */}
            <section className="space-y-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/65 p-4">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Find Friends
                </h2>
                <p className="text-[11px] text-zinc-500">
                  Search by @username to send a follow request
                </p>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search @username..."
                  aria-label="Search users by username"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-purple-500/70 focus:outline-none"
                />
              </div>

              {searchingUsers && (
                <p className="text-xs text-zinc-500">Searching...</p>
              )}

              {activeResults.length > 0 && (
                <ul className="space-y-2">
                  {activeResults.map((u) => {
                    const outStatus = getOutgoingStatus(u.uid);
                    const busy =
                      socialBusyId === u.uid ||
                      socialBusyId === `${user.uid}_${u.uid}`;

                    return (
                      <li
                        key={u.uid}
                        className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/75 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-zinc-100">
                              @{u.username}
                            </span>
                            <PrivacyRemarkBadge
                              privacyMode={u.privacyMode}
                              compact
                            />
                          </div>
                          <p className="truncate text-[11px] text-zinc-500">
                            {u.displayName}
                          </p>
                        </div>

                        {outStatus === "accepted" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRemoveRelation(user.uid, u.uid)}
                            className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-purple-500/40 hover:text-purple-300"
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                            <span>Following</span>
                          </button>
                        ) : outStatus === "pending" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRemoveRelation(user.uid, u.uid)}
                            className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200"
                          >
                            <Clock className="h-3.5 w-3.5" />
                            <span>Requested</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleSendFollow(u.uid)}
                            className="inline-flex items-center gap-1 rounded-xl bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-purple-500"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            <span>Follow</span>
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Incoming Follow Requests */}
            {incomingRequests.length > 0 && (
              <section className="space-y-2.5 rounded-2xl border border-purple-500/30 bg-purple-500/5 p-4">
                <h2 className="text-sm font-semibold text-zinc-100">
                  Follow Requests ({incomingRequests.length})
                </h2>
                <ul className="space-y-2">
                  {incomingRequests.map((req) => (
                    <li
                      key={req.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-100">
                          @{req.profile?.username || req.followerId.slice(0, 6)}
                        </p>
                        <p className="truncate text-[11px] text-zinc-500">
                          {req.profile?.displayName || "Showly User"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={socialBusyId === req.followerId}
                          onClick={() => handleAcceptRequest(req.followerId)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          disabled={socialBusyId === `${req.followerId}_${user.uid}`}
                          onClick={() =>
                            handleRemoveRelation(req.followerId, user.uid)
                          }
                          aria-label="Decline follow request"
                          className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:text-purple-300"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Following & Followers Lists */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <section className="space-y-2 rounded-2xl border border-zinc-800/90 bg-zinc-900/55 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Following ({following.length})
                </h3>
                {following.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    You aren&apos;t following anyone yet.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {following.map((rel) => (
                      <li
                        key={rel.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-zinc-200">
                            @{rel.profile?.username || rel.followingId.slice(0, 6)}
                          </span>
                          {rel.status === "pending" && (
                            <span className="ml-1.5 text-[10px] text-amber-400">
                              (pending)
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleRemoveRelation(rel.followerId, rel.followingId)
                          }
                          className="text-[11px] text-zinc-500 hover:text-purple-400"
                        >
                          {rel.status === "pending" ? "Cancel" : "Unfollow"}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="space-y-2 rounded-2xl border border-zinc-800/90 bg-zinc-900/55 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Followers ({followers.length})
                </h3>
                {followers.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    No accepted followers yet.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {followers.map((rel) => (
                      <li
                        key={rel.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs"
                      >
                        <span className="truncate font-semibold text-zinc-200">
                          @{rel.profile?.username || rel.followerId.slice(0, 6)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleRemoveRelation(rel.followerId, rel.followingId)
                          }
                          className="text-[11px] text-zinc-500 hover:text-purple-400"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Desktop & Cross-Device Google Chrome Extension Sync */}
            <section className="space-y-2.5 rounded-2xl border border-zinc-800/90 bg-zinc-900/55 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Puzzle className="h-4 w-4 text-purple-400" />
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-100">
                      Google Chrome Auto-Sync Extension
                    </h3>
                    <p className="text-[11px] text-zinc-500">
                      Auto-syncs 30s+ watches plus cross-device Chrome Sync history every 15 min
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const ok = syncDesktopExtension();
                      setExtNotice(
                        ok
                          ? "Linked! Pulling recent Google Chrome YouTube history in background..."
                          : "Sign in first to link the extension."
                      );
                    }}
                    className="rounded-xl border border-zinc-700/80 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-purple-500/50 hover:text-white"
                  >
                    Link Extension
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!user) {
                        setExtNotice("Sign in first to sync Chrome history.");
                        return;
                      }
                      const onResult = (e: Event) => {
                        const detail = (e as CustomEvent<{ ok?: boolean; imported?: number; error?: string }>).detail;
                        window.removeEventListener("showly:extension-sync-result", onResult);
                        if (detail?.ok) {
                          setExtNotice(
                            `Synced ${Number(detail.imported || 0)} watches from Google Chrome history.`
                          );
                        } else {
                          setExtNotice(
                            detail?.error || "Make sure the Showly Chrome Extension is loaded & linked first."
                          );
                        }
                      };
                      window.addEventListener("showly:extension-sync-result", onResult);
                      window.dispatchEvent(new CustomEvent("showly:sync-extension-history"));
                      setExtNotice("Triggered Chrome history backfill via extension...");
                    }}
                    className="rounded-xl bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-purple-500"
                  >
                    Sync Chrome History Now
                  </button>
                </div>
              </div>
              {extNotice && (
                <p className="text-xs text-emerald-400">{extNotice}</p>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
