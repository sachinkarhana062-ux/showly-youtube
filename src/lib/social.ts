import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { getOrFetchVideoMetadata } from "@/lib/firestore";
import type {
  FollowRelation,
  FriendActivityItem,
  UserPrivacyMode,
  UserProfile,
} from "@/types";

const USERNAME_REGEX = /^[a-z0-9_]{3,20}$/;

function toDate(value: unknown): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return new Date();
}

export function normalizeUsername(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 20);
}

export function isValidUsername(username: string): boolean {
  return USERNAME_REGEX.test(username);
}

export function getFollowDocId(followerId: string, followingId: string): string {
  return `${followerId}_${followingId}`;
}

function mapUserProfile(uid: string, data: Record<string, unknown>): UserProfile {
  const modeRaw = String(data.privacyMode || "all_followers");
  const privacyMode: UserPrivacyMode =
    modeRaw === "selected_only" || modeRaw === "private"
      ? modeRaw
      : "all_followers";

  return {
    uid,
    username: String(data.username || ""),
    displayName: String(data.displayName || "Showly User"),
    photoURL: String(data.photoURL || ""),
    privacyMode,
    selectedViewerUids: Array.isArray(data.selectedViewerUids)
      ? data.selectedViewerUids.map((v) => String(v))
      : [],
    shareWatchHistory:
      typeof data.shareWatchHistory === "boolean"
        ? data.shareWatchHistory
        : privacyMode !== "private",
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  if (!db) return null;
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  return mapUserProfile(snap.id, snap.data());
}

/**
 * Claims or updates a unique `@username` and profile metadata atomically.
 */
export async function saveUserProfile(params: {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string;
  privacyMode: UserPrivacyMode;
  selectedViewerUids: string[];
  shareWatchHistory: boolean;
}): Promise<UserProfile> {
  if (!db) throw new Error("Firebase is not configured.");
  const firestore = db;

  const cleanUsername = normalizeUsername(params.username);
  if (!isValidUsername(cleanUsername)) {
    throw new Error(
      "Username must be 3–20 characters using lowercase letters, numbers, or underscores."
    );
  }

  const userRef = doc(firestore, "users", params.uid);
  const newUsernameRef = doc(firestore, "usernames", cleanUsername);

  await runTransaction(firestore, async (tx) => {
    const [userSnap, usernameSnap] = await Promise.all([
      tx.get(userRef),
      tx.get(newUsernameRef),
    ]);

    if (usernameSnap.exists() && usernameSnap.data()?.uid !== params.uid) {
      throw new Error(`@${cleanUsername} is already taken. Try another username.`);
    }

    const oldUsername = userSnap.exists()
      ? String(userSnap.data()?.username || "")
      : "";

    if (oldUsername && oldUsername !== cleanUsername) {
      tx.delete(doc(firestore, "usernames", oldUsername));
    }

    tx.set(newUsernameRef, {
      uid: params.uid,
      updatedAt: serverTimestamp(),
    });

    tx.set(
      userRef,
      {
        uid: params.uid,
        username: cleanUsername,
        displayName: params.displayName.trim().slice(0, 60) || cleanUsername,
        photoURL: params.photoURL.trim().slice(0, 500),
        privacyMode: params.privacyMode,
        selectedViewerUids: Array.from(new Set(params.selectedViewerUids)).slice(
          0,
          200
        ),
        shareWatchHistory: params.shareWatchHistory,
        createdAt: userSnap.exists()
          ? userSnap.data()?.createdAt || serverTimestamp()
          : serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  });

  return {
    uid: params.uid,
    username: cleanUsername,
    displayName: params.displayName.trim().slice(0, 60) || cleanUsername,
    photoURL: params.photoURL.trim().slice(0, 500),
    privacyMode: params.privacyMode,
    selectedViewerUids: Array.from(new Set(params.selectedViewerUids)).slice(0, 200),
    shareWatchHistory: params.shareWatchHistory,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export async function searchUsersByUsername(
  rawQuery: string,
  excludeUid?: string
): Promise<UserProfile[]> {
  if (!db) return [];
  const qNorm = normalizeUsername(rawQuery);
  if (!qNorm) return [];

  const q = query(
    collection(db, "users"),
    where("username", ">=", qNorm),
    where("username", "<=", `${qNorm}\uf8ff`),
    limit(12)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => mapUserProfile(d.id, d.data()))
    .filter((u) => u.uid !== excludeUid);
}

export async function fetchFollowOverview(myUid: string): Promise<{
  following: FollowRelation[];
  followers: FollowRelation[];
  incomingRequests: FollowRelation[];
}> {
  if (!db) {
    return { following: [], followers: [], incomingRequests: [] };
  }
  const firestore = db;

  const [outSnap, inSnap] = await Promise.all([
    getDocs(query(collection(firestore, "follows"), where("followerId", "==", myUid))),
    getDocs(query(collection(firestore, "follows"), where("followingId", "==", myUid))),
  ]);

  const outList: FollowRelation[] = outSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      followerId: String(data.followerId),
      followingId: String(data.followingId),
      status: data.status === "accepted" ? "accepted" : "pending",
      createdAt: toDate(data.createdAt),
      updatedAt: toDate(data.updatedAt),
    };
  });

  const inList: FollowRelation[] = inSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      followerId: String(data.followerId),
      followingId: String(data.followingId),
      status: data.status === "accepted" ? "accepted" : "pending",
      createdAt: toDate(data.createdAt),
      updatedAt: toDate(data.updatedAt),
    };
  });

  const profileUids = Array.from(
    new Set([
      ...outList.map((f) => f.followingId),
      ...inList.map((f) => f.followerId),
    ])
  );

  const profiles = await Promise.all(profileUids.map((id) => fetchUserProfile(id)));
  const profileMap = new Map<string, UserProfile>();
  for (const p of profiles) {
    if (p) profileMap.set(p.uid, p);
  }

  for (const rel of outList) {
    rel.profile = profileMap.get(rel.followingId);
  }
  for (const rel of inList) {
    rel.profile = profileMap.get(rel.followerId);
  }

  return {
    following: outList.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    followers: inList
      .filter((r) => r.status === "accepted")
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    incomingRequests: inList
      .filter((r) => r.status === "pending")
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
  };
}

export async function sendFollowRequest(
  followerId: string,
  followingId: string
): Promise<void> {
  if (!db) throw new Error("Firebase is not configured.");
  if (followerId === followingId) {
    throw new Error("You cannot follow yourself.");
  }
  const ref = doc(db, "follows", getFollowDocId(followerId, followingId));
  await setDoc(ref, {
    followerId,
    followingId,
    status: "pending",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function acceptFollowRequest(
  followerId: string,
  followingId: string
): Promise<void> {
  if (!db) throw new Error("Firebase is not configured.");
  const ref = doc(db, "follows", getFollowDocId(followerId, followingId));
  await setDoc(
    ref,
    {
      status: "accepted",
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function removeFollowRelation(
  followerId: string,
  followingId: string
): Promise<void> {
  if (!db) throw new Error("Firebase is not configured.");
  await deleteDoc(doc(db, "follows", getFollowDocId(followerId, followingId)));
}

function canViewerSeeActivity(profile: UserProfile, viewerUid: string): boolean {
  if (profile.privacyMode === "all_followers") return true;
  if (profile.privacyMode === "selected_only") {
    return profile.selectedViewerUids.includes(viewerUid);
  }
  return false;
}

export interface FollowingAccessStatus {
  profile: UserProfile;
  canViewActivity: boolean;
  remark: string;
}

export interface FriendVideoRating {
  actor: UserProfile;
  score: number;
  updatedAt: Date;
}

export interface FriendVideoNote {
  id: string;
  actor: UserProfile;
  content: string;
  videoTimestampSec: number | null;
  createdAt: Date;
}

export function getPrivacyRemarkText(
  profile: UserProfile,
  canViewActivity: boolean
): string {
  if (profile.privacyMode === "private") {
    return "Restricted full access for privacy reasons (Private)";
  }
  if (profile.privacyMode === "selected_only") {
    return canViewActivity
      ? "Allowed selected friends only (partial access for privacy)"
      : "Restricted access to selected friends only";
  }
  if (!profile.shareWatchHistory) {
    return "Allowed ratings & notes only (restricted watch history for privacy)";
  }
  return "Allowed full follower access";
}

export async function fetchFollowingAccessStatuses(
  viewerUid: string
): Promise<FollowingAccessStatus[]> {
  if (!db) return [];
  const followSnap = await getDocs(
    query(
      collection(db, "follows"),
      where("followerId", "==", viewerUid),
      where("status", "==", "accepted")
    )
  );
  const followingUids = followSnap.docs
    .map((d) => String(d.data().followingId || ""))
    .filter(Boolean);
  if (followingUids.length === 0) return [];

  const profiles = await Promise.all(
    followingUids.map((uid) => fetchUserProfile(uid))
  );

  return profiles
    .filter((p): p is UserProfile => p !== null)
    .map((profile) => {
      const canView = canViewerSeeActivity(profile, viewerUid);
      return {
        profile,
        canViewActivity: canView,
        remark: getPrivacyRemarkText(profile, canView),
      };
    });
}

/**
 * Fetches 0-10 ratings from allowed followed friends for a specific video.
 */
export async function fetchFriendsRatingsForVideo(
  viewerUid: string,
  videoId: string
): Promise<FriendVideoRating[]> {
  if (!db) return [];
  const firestore = db;
  const statuses = await fetchFollowingAccessStatuses(viewerUid);
  const allowed = statuses.filter((s) => s.canViewActivity).map((s) => s.profile);
  if (allowed.length === 0) return [];

  const results: FriendVideoRating[] = [];
  await Promise.all(
    allowed.map(async (friend) => {
      try {
        const snap = await getDocs(
          query(
            collection(firestore, "ratings"),
            where("userId", "==", friend.uid),
            where("videoId", "==", videoId)
          )
        );
        for (const d of snap.docs) {
          const data = d.data();
          results.push({
            actor: friend,
            score: Number(data.score),
            updatedAt: toDate(data.updatedAt),
          });
        }
      } catch {
        // Skip if friend's privacy changed mid-fetch
      }
    })
  );

  results.sort((a, b) => b.score - a.score);
  return results;
}

/**
 * Fetches follower-only reflections from allowed followed friends for a specific video.
 */
export async function fetchFriendsNotesForVideo(
  viewerUid: string,
  videoId: string
): Promise<FriendVideoNote[]> {
  if (!db) return [];
  const firestore = db;
  const statuses = await fetchFollowingAccessStatuses(viewerUid);
  const allowed = statuses.filter((s) => s.canViewActivity).map((s) => s.profile);
  if (allowed.length === 0) return [];

  const results: FriendVideoNote[] = [];
  await Promise.all(
    allowed.map(async (friend) => {
      try {
        const snap = await getDocs(
          query(
            collection(firestore, "notes"),
            where("userId", "==", friend.uid),
            where("videoId", "==", videoId),
            where("visibility", "==", "followers_only")
          )
        );
        for (const d of snap.docs) {
          const data = d.data();
          results.push({
            id: d.id,
            actor: friend,
            content: String(data.content || ""),
            videoTimestampSec:
              typeof data.videoTimestampSec === "number"
                ? data.videoTimestampSec
                : null,
            createdAt: toDate(data.createdAt),
          });
        }
      } catch {
        // Skip if friend's privacy changed mid-fetch
      }
    })
  );

  results.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return results;
}

/**
 * Loads the Friends' Activity Feed (ratings, follower-only notes, and shared watch logs)
 * from accepted followings whose privacy settings allow `viewerUid`.
 */
export async function fetchFriendsActivityFeed(
  viewerUid: string
): Promise<FriendActivityItem[]> {
  if (!db) return [];
  const firestore = db;

  const followSnap = await getDocs(
    query(
      collection(firestore, "follows"),
      where("followerId", "==", viewerUid),
      where("status", "==", "accepted")
    )
  );

  const followingUids = followSnap.docs
    .map((d) => String(d.data().followingId || ""))
    .filter(Boolean);

  if (followingUids.length === 0) return [];

  const friendProfilesRaw = await Promise.all(
    followingUids.map((uid) => fetchUserProfile(uid))
  );
  const allowedFriends = friendProfilesRaw.filter(
    (p): p is UserProfile => Boolean(p && canViewerSeeActivity(p, viewerUid))
  );

  if (allowedFriends.length === 0) return [];

  const profileMap = new Map(allowedFriends.map((p) => [p.uid, p]));

  type RawEvent = {
    id: string;
    type: "rating" | "note" | "watch";
    uid: string;
    videoId: string;
    createdAt: Date;
    ratingScore?: number;
    noteContent?: string;
    videoTimestampSec?: number | null;
  };

  const rawEvents: RawEvent[] = [];

  await Promise.all(
    allowedFriends.map(async (friend) => {
      const [ratingsRes, notesRes, watchesRes] = await Promise.allSettled([
        getDocs(
          query(
            collection(firestore, "ratings"),
            where("userId", "==", friend.uid),
            limit(20)
          )
        ),
        getDocs(
          query(
            collection(firestore, "notes"),
            where("userId", "==", friend.uid),
            where("visibility", "==", "followers_only"),
            limit(20)
          )
        ),
        getDocs(
          query(
            collection(firestore, "watch_logs"),
            where("userId", "==", friend.uid),
            where("isSharedWithFollowers", "==", true),
            limit(20)
          )
        ),
      ]);

      if (ratingsRes.status === "fulfilled") {
        for (const d of ratingsRes.value.docs) {
          const data = d.data();
          rawEvents.push({
            id: `r_${d.id}`,
            type: "rating",
            uid: friend.uid,
            videoId: String(data.videoId),
            createdAt: toDate(data.updatedAt),
            ratingScore: Number(data.score),
          });
        }
      }

      if (notesRes.status === "fulfilled") {
        for (const d of notesRes.value.docs) {
          const data = d.data();
          rawEvents.push({
            id: `n_${d.id}`,
            type: "note",
            uid: friend.uid,
            videoId: String(data.videoId),
            createdAt: toDate(data.createdAt),
            noteContent: String(data.content || ""),
            videoTimestampSec:
              typeof data.videoTimestampSec === "number"
                ? data.videoTimestampSec
                : null,
          });
        }
      }

      if (watchesRes.status === "fulfilled") {
        for (const d of watchesRes.value.docs) {
          const data = d.data();
          rawEvents.push({
            id: `w_${d.id}`,
            type: "watch",
            uid: friend.uid,
            videoId: String(data.videoId),
            createdAt: toDate(data.watchedAt),
          });
        }
      }
    })
  );

  rawEvents.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const topEvents = rawEvents.slice(0, 60);

  const uniqueVideoIds = Array.from(new Set(topEvents.map((e) => e.videoId)));
  const metas = await Promise.all(
    uniqueVideoIds.map((vid) => getOrFetchVideoMetadata(vid, true))
  );
  const metaMap = new Map(metas.map((m) => [m.videoId, m]));

  return topEvents
    .map((ev): FriendActivityItem | null => {
      const actor = profileMap.get(ev.uid);
      if (!actor) return null;
      const meta = metaMap.get(ev.videoId);
      return {
        id: ev.id,
        type: ev.type,
        actor,
        videoId: ev.videoId,
        videoTitle: meta?.title || `YouTube Video (${ev.videoId})`,
        videoAuthor: meta?.authorName || "YouTube",
        videoThumbnail:
          meta?.thumbnailUrl ||
          `https://i.ytimg.com/vi/${ev.videoId}/hqdefault.jpg`,
        createdAt: ev.createdAt,
        ratingScore: ev.ratingScore,
        noteContent: ev.noteContent,
        videoTimestampSec: ev.videoTimestampSec,
      };
    })
    .filter((item): item is FriendActivityItem => item !== null);
}
