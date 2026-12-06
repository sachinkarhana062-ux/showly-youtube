import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { TagScope, TagVoteValue, UserVideoTag, VideoTag } from "@/types";

function toDate(value: unknown): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return new Date();
}

export function getUserVideoTagId(uid: string, videoId: string, categorySlug: string): string {
  return `${uid}_${videoId}_${categorySlug}`;
}

export function getVideoTagId(videoId: string, categorySlug: string): string {
  return `${videoId}_${categorySlug}`;
}

export function getTagVoteId(videoId: string, categorySlug: string, uid: string): string {
  return `${videoId}_${categorySlug}_${uid}`;
}

function mapUserVideoTag(id: string, data: Record<string, unknown>): UserVideoTag {
  const scopeRaw = String(data.scope || "personal");
  const scope: TagScope =
    scopeRaw === "followers" || scopeRaw === "community" ? scopeRaw : "personal";
  return {
    id,
    uid: String(data.uid),
    videoId: String(data.videoId),
    categorySlug: String(data.categorySlug),
    categoryLabel: String(data.categoryLabel || data.categorySlug),
    scope,
    shortNote: String(data.shortNote || ""),
    createdAt: toDate(data.createdAt),
  };
}

function mapVideoTag(id: string, data: Record<string, unknown>): VideoTag {
  const upvotes = Number(data.upvotes || 0);
  const downvotes = Number(data.downvotes || 0);
  return {
    id,
    videoId: String(data.videoId),
    categorySlug: String(data.categorySlug),
    categoryLabel: String(data.categoryLabel || data.categorySlug),
    upvotes,
    downvotes,
    netScore:
      typeof data.netScore === "number" ? data.netScore : upvotes - downvotes,
    tagCount: Number(data.tagCount || 0),
    updatedAt: toDate(data.updatedAt),
  };
}

const followingCache = new Map<string, { uids: string[]; fetchedAt: number }>();

/**
 * Looks up accepted following UIDs from Phase 2's `follows` collection if present,
 * cached briefly in memory to avoid redundant network reads across video switches.
 */
export async function fetchAcceptedFollowingUids(uid: string): Promise<string[]> {
  if (!db) return [];
  const cached = followingCache.get(uid);
  if (cached && Date.now() - cached.fetchedAt < 60_000) {
    return cached.uids;
  }
  try {
    const q = query(
      collection(db, "follows"),
      where("followerId", "==", uid),
      where("status", "==", "accepted")
    );
    const snap = await getDocs(q);
    const uids = snap.docs
      .map((d) => String(d.data().followingId || ""))
      .filter(Boolean);
    followingCache.set(uid, { uids, fetchedAt: Date.now() });
    return uids;
  } catch {
    return [];
  }
}

async function fetchUserHandles(uids: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (!db || uids.length === 0) return map;

  const unique = Array.from(new Set(uids));
  const firestore = db;
  await Promise.all(
    unique.map(async (uid) => {
      try {
        const snap = await getDoc(doc(firestore, "users", uid));
        if (snap.exists()) {
          const data = snap.data();
          const handle = data.username
            ? `@${String(data.username)}`
            : String(data.displayName || "");
          if (handle) map.set(uid, handle);
        }
      } catch {
        // Optional profile metadata
      }
    })
  );
  return map;
}

export async function fetchMyVideoTagsForVideo(
  uid: string,
  videoId: string
): Promise<UserVideoTag[]> {
  if (!db) return [];
  const q = query(
    collection(db, "user_video_tags"),
    where("uid", "==", uid),
    where("videoId", "==", videoId),
    orderBy("createdAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapUserVideoTag(d.id, d.data()));
}

export async function fetchFollowingVideoTagsForVideo(
  myUid: string,
  videoId: string
): Promise<UserVideoTag[]> {
  if (!db) return [];
  const followingUids = await fetchAcceptedFollowingUids(myUid);
  if (followingUids.length === 0) return [];

  const firestore = db;
  const results: UserVideoTag[] = [];

  // Firestore limits total disjunctions across `in` clauses to 30 (10 * 2 = 20)
  for (let i = 0; i < followingUids.length; i += 10) {
    const chunk = followingUids.slice(i, i + 10);
    const q = query(
      collection(firestore, "user_video_tags"),
      where("videoId", "==", videoId),
      where("uid", "in", chunk),
      where("scope", "in", ["followers", "community"])
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      results.push(mapUserVideoTag(d.id, d.data()));
    }
  }

  const handles = await fetchUserHandles(results.map((r) => r.uid));
  for (const item of results) {
    item.authorHandle = handles.get(item.uid) || `User ${item.uid.slice(0, 6)}`;
  }

  results.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return results;
}

export async function fetchCommunityTagsForVideo(videoId: string): Promise<VideoTag[]> {
  if (!db) return [];
  const q = query(
    collection(db, "video_tags"),
    where("videoId", "==", videoId),
    orderBy("netScore", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapVideoTag(d.id, d.data()));
}

export async function fetchMyTagVotesForVideo(
  uid: string,
  videoId: string
): Promise<Record<string, TagVoteValue>> {
  if (!db) return {};
  const q = query(
    collection(db, "tag_votes"),
    where("uid", "==", uid),
    where("videoId", "==", videoId)
  );
  const snap = await getDocs(q);
  const votes: Record<string, TagVoteValue> = {};
  for (const d of snap.docs) {
    const data = d.data();
    const v = Number(data.vote);
    if (v === 1 || v === -1) {
      votes[String(data.categorySlug)] = v;
    }
  }
  return votes;
}

/**
 * Saves or updates a user's tag on a video. When `scope === "community"`,
 * atomically upserts `video_tags/${videoId}_${categorySlug}` and casts an initial +1 vote
 * if the user hasn't voted on that video-category tag yet.
 */
export async function markVideoCategory(params: {
  uid: string;
  videoId: string;
  categorySlug: string;
  categoryLabel: string;
  scope: TagScope;
  shortNote?: string;
}): Promise<void> {
  if (!db) throw new Error("Firebase is not configured.");
  const firestore = db;
  const cleanNote = (params.shortNote || "").trim().slice(0, 140);

  const userTagRef = doc(
    firestore,
    "user_video_tags",
    getUserVideoTagId(params.uid, params.videoId, params.categorySlug)
  );
  const videoTagRef = doc(
    firestore,
    "video_tags",
    getVideoTagId(params.videoId, params.categorySlug)
  );
  const voteRef = doc(
    firestore,
    "tag_votes",
    getTagVoteId(params.videoId, params.categorySlug, params.uid)
  );

  await runTransaction(firestore, async (tx) => {
    const existingUserTagSnap = await tx.get(userTagRef);
    const existingVideoTagSnap =
      params.scope === "community" ? await tx.get(videoTagRef) : null;
    const existingVoteSnap =
      params.scope === "community" ? await tx.get(voteRef) : null;

    const wasCommunity =
      existingUserTagSnap.exists() &&
      existingUserTagSnap.data()?.scope === "community";

    tx.set(
      userTagRef,
      {
        uid: params.uid,
        videoId: params.videoId,
        categorySlug: params.categorySlug,
        categoryLabel: params.categoryLabel,
        scope: params.scope,
        shortNote: cleanNote,
        createdAt: existingUserTagSnap.exists()
          ? existingUserTagSnap.data()?.createdAt || serverTimestamp()
          : serverTimestamp(),
      },
      { merge: true }
    );

    if (params.scope === "community" && existingVideoTagSnap && existingVoteSnap) {
      const alreadyVoted = existingVoteSnap.exists();
      const upvoteDelta = alreadyVoted ? 0 : 1;
      const tagCountDelta = wasCommunity ? 0 : 1;

      if (!alreadyVoted) {
        tx.set(voteRef, {
          videoId: params.videoId,
          categorySlug: params.categorySlug,
          uid: params.uid,
          vote: 1,
          updatedAt: serverTimestamp(),
        });
      }

      if (!existingVideoTagSnap.exists()) {
        tx.set(videoTagRef, {
          videoId: params.videoId,
          categorySlug: params.categorySlug,
          categoryLabel: params.categoryLabel,
          upvotes: 1,
          downvotes: 0,
          netScore: 1,
          tagCount: 1,
          updatedAt: serverTimestamp(),
        });
      } else {
        const cur = existingVideoTagSnap.data();
        const nextUp = Number(cur.upvotes || 0) + upvoteDelta;
        const nextDown = Number(cur.downvotes || 0);
        const nextTagCount = Math.max(1, Number(cur.tagCount || 0) + tagCountDelta);
        tx.update(videoTagRef, {
          categoryLabel: params.categoryLabel,
          upvotes: nextUp,
          downvotes: nextDown,
          netScore: nextUp - nextDown,
          tagCount: nextTagCount,
          updatedAt: serverTimestamp(),
        });
      }
    }
  });
}

export async function removeUserVideoTag(params: {
  uid: string;
  videoId: string;
  categorySlug: string;
}): Promise<void> {
  if (!db) throw new Error("Firebase is not configured.");
  const firestore = db;

  const userTagRef = doc(
    firestore,
    "user_video_tags",
    getUserVideoTagId(params.uid, params.videoId, params.categorySlug)
  );
  const videoTagRef = doc(
    firestore,
    "video_tags",
    getVideoTagId(params.videoId, params.categorySlug)
  );

  await runTransaction(firestore, async (tx) => {
    const userTagSnap = await tx.get(userTagRef);
    if (!userTagSnap.exists()) return;

    const wasCommunity = userTagSnap.data()?.scope === "community";
    const videoTagSnap = wasCommunity ? await tx.get(videoTagRef) : null;

    tx.delete(userTagRef);

    if (wasCommunity && videoTagSnap?.exists()) {
      const curCount = Number(videoTagSnap.data()?.tagCount || 1);
      tx.update(videoTagRef, {
        tagCount: Math.max(0, curCount - 1),
        updatedAt: serverTimestamp(),
      });
    }
  });
}

/**
 * Atomically casts, switches, or toggles off a constructive accuracy vote
 * on `video_tags/${videoId}_${categorySlug}`.
 */
export async function voteOnVideoTag(params: {
  uid: string;
  videoId: string;
  categorySlug: string;
  desiredVote: TagVoteValue;
}): Promise<{ myVote: TagVoteValue | null; updatedTag: VideoTag | null }> {
  if (!db) throw new Error("Firebase is not configured.");
  const firestore = db;

  const voteRef = doc(
    firestore,
    "tag_votes",
    getTagVoteId(params.videoId, params.categorySlug, params.uid)
  );
  const videoTagRef = doc(
    firestore,
    "video_tags",
    getVideoTagId(params.videoId, params.categorySlug)
  );

  let nextMyVote: TagVoteValue | null = null;
  let updatedTag: VideoTag | null = null;

  await runTransaction(firestore, async (tx) => {
    const [voteSnap, videoTagSnap] = await Promise.all([
      tx.get(voteRef),
      tx.get(videoTagRef),
    ]);

    if (!videoTagSnap.exists()) {
      throw new Error("Community tag no longer exists.");
    }

    const curData = videoTagSnap.data();
    let upvotes = Number(curData.upvotes || 0);
    let downvotes = Number(curData.downvotes || 0);
    const existingVote = voteSnap.exists() ? Number(voteSnap.data().vote) : 0;

    if (existingVote === params.desiredVote) {
      // Toggle off
      if (params.desiredVote === 1) upvotes = Math.max(0, upvotes - 1);
      if (params.desiredVote === -1) downvotes = Math.max(0, downvotes - 1);
      tx.delete(voteRef);
      nextMyVote = null;
    } else {
      // Remove previous opposite vote if switching
      if (existingVote === 1) upvotes = Math.max(0, upvotes - 1);
      if (existingVote === -1) downvotes = Math.max(0, downvotes - 1);

      if (params.desiredVote === 1) upvotes += 1;
      if (params.desiredVote === -1) downvotes += 1;

      tx.set(voteRef, {
        videoId: params.videoId,
        categorySlug: params.categorySlug,
        uid: params.uid,
        vote: params.desiredVote,
        updatedAt: serverTimestamp(),
      });
      nextMyVote = params.desiredVote;
    }

    const netScore = upvotes - downvotes;
    tx.update(videoTagRef, {
      upvotes,
      downvotes,
      netScore,
      updatedAt: serverTimestamp(),
    });

    updatedTag = {
      id: videoTagSnap.id,
      videoId: String(curData.videoId),
      categorySlug: String(curData.categorySlug),
      categoryLabel: String(curData.categoryLabel || curData.categorySlug),
      upvotes,
      downvotes,
      netScore,
      tagCount: Number(curData.tagCount || 0),
      updatedAt: new Date(),
    };
  });

  return { myVote: nextMyVote, updatedTag };
}

/**
 * Fetches community tag counts per category slug for `/explore`.
 */
export async function fetchCategoryVideoCounts(): Promise<Record<string, number>> {
  if (!db) return {};
  try {
    const q = query(collection(db, "video_tags"), limit(500));
    const snap = await getDocs(q);
    const counts: Record<string, number> = {};
    for (const d of snap.docs) {
      const data = d.data();
      const slug = String(data.categorySlug || "");
      const netScore = Number(data.netScore || 0);
      if (slug && netScore > -3) {
        counts[slug] = (counts[slug] || 0) + 1;
      }
    }
    return counts;
  } catch {
    return {};
  }
}

export async function fetchCategoryVaultVideos(
  uid: string,
  categorySlug: string
): Promise<UserVideoTag[]> {
  if (!db) return [];
  const q = query(
    collection(db, "user_video_tags"),
    where("uid", "==", uid),
    where("categorySlug", "==", categorySlug),
    orderBy("createdAt", "desc"),
    limit(50)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapUserVideoTag(d.id, d.data()));
}

export async function fetchCategoryFollowingVideos(
  myUid: string,
  categorySlug: string
): Promise<UserVideoTag[]> {
  if (!db) return [];
  const followingUids = await fetchAcceptedFollowingUids(myUid);
  if (followingUids.length === 0) return [];

  const firestore = db;
  const results: UserVideoTag[] = [];

  for (let i = 0; i < followingUids.length; i += 10) {
    const chunk = followingUids.slice(i, i + 10);
    const q = query(
      collection(firestore, "user_video_tags"),
      where("categorySlug", "==", categorySlug),
      where("uid", "in", chunk),
      where("scope", "in", ["followers", "community"])
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      results.push(mapUserVideoTag(d.id, d.data()));
    }
  }

  const handles = await fetchUserHandles(results.map((r) => r.uid));
  for (const item of results) {
    item.authorHandle = handles.get(item.uid) || `User ${item.uid.slice(0, 6)}`;
  }

  results.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return results;
}

export async function fetchCategoryCommunityVideos(
  categorySlug: string
): Promise<VideoTag[]> {
  if (!db) return [];
  const q = query(
    collection(db, "video_tags"),
    where("categorySlug", "==", categorySlug),
    orderBy("netScore", "desc"),
    limit(50)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapVideoTag(d.id, d.data()));
}
