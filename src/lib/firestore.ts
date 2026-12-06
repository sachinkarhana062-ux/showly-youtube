import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { getFallbackThumbnailUrl, getYouTubeWatchUrl } from "@/lib/youtube";
import type {
  NoteVisibility,
  RatingHistoryEntry,
  UserRating,
  VideoMetadata,
  VideoNote,
  WatchLog,
} from "@/types";

function toDate(value: unknown): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return new Date();
}

const videoMetadataCache = new Map<string, VideoMetadata>();
const pendingMetadataFetches = new Map<string, Promise<VideoMetadata>>();

/**
 * Fetches video metadata from in-memory cache, then Firestore cache / /api/oembed,
 * and persists new metadata to Firestore `videos/{videoId}` in the background.
 */
export function getOrFetchVideoMetadata(
  videoId: string,
  canWriteCache: boolean
): Promise<VideoMetadata> {
  const memCached = videoMetadataCache.get(videoId);
  if (memCached) {
    return Promise.resolve(memCached);
  }

  const pending = pendingMetadataFetches.get(videoId);
  if (pending) {
    return pending;
  }

  const task = (async (): Promise<VideoMetadata> => {
    if (db && canWriteCache) {
      try {
        const ref = doc(db, "videos", videoId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const data = snap.data();
          const result: VideoMetadata = {
            videoId,
            title: String(data.title || "YouTube Video"),
            authorName: String(data.authorName || "YouTube Creator"),
            thumbnailUrl: String(data.thumbnailUrl || getFallbackThumbnailUrl(videoId)),
            cachedAt: toDate(data.cachedAt),
          };
          videoMetadataCache.set(videoId, result);
          return result;
        }
      } catch {
        // Fall through to oEmbed fetch if Firestore cache read fails
      }
    }

    let title = "YouTube Video";
    let authorName = "YouTube";
    let thumbnailUrl = getFallbackThumbnailUrl(videoId);

    try {
      const res = await fetch(`/api/oembed?videoId=${encodeURIComponent(videoId)}`);
      if (res.ok) {
        const payload = (await res.json()) as {
          title?: string;
          authorName?: string;
          thumbnailUrl?: string;
        };
        if (payload.title) title = payload.title;
        if (payload.authorName) authorName = payload.authorName;
        if (payload.thumbnailUrl) thumbnailUrl = payload.thumbnailUrl;
      }
    } catch {
      // Keep fallback metadata
    }

    const metadata: VideoMetadata = {
      videoId,
      title,
      authorName,
      thumbnailUrl,
      cachedAt: new Date(),
    };
    videoMetadataCache.set(videoId, metadata);

    if (db && canWriteCache) {
      // Fire-and-forget Firestore cache write so UI renders immediately
      void setDoc(
        doc(db, "videos", videoId),
        {
          videoId,
          title,
          authorName,
          thumbnailUrl,
          watchUrl: getYouTubeWatchUrl(videoId),
          cachedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
    }

    return metadata;
  })().finally(() => {
    pendingMetadataFetches.delete(videoId);
  });

  pendingMetadataFetches.set(videoId, task);
  return task;
}

export async function logWatchEntry(
  userId: string,
  videoId: string,
  isSharedWithFollowers = false
): Promise<WatchLog | null> {
  if (!db) return null;
  const docRef = await addDoc(collection(db, "watch_logs"), {
    userId,
    videoId,
    watchedAt: serverTimestamp(),
    isSharedWithFollowers,
  });

  return {
    id: docRef.id,
    userId,
    videoId,
    watchedAt: new Date(),
    isSharedWithFollowers,
  };
}

export async function updateWatchLogSharing(
  logId: string,
  isSharedWithFollowers: boolean
): Promise<void> {
  if (!db) return;
  await updateDoc(doc(db, "watch_logs", logId), {
    isSharedWithFollowers,
  });
}

export async function fetchWatchLogs(userId: string, videoId: string): Promise<WatchLog[]> {
  if (!db) return [];
  const q = query(
    collection(db, "watch_logs"),
    where("userId", "==", userId),
    where("videoId", "==", videoId)
  );
  const snap = await getDocs(q);
  const logs: WatchLog[] = snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      userId: String(data.userId),
      videoId: String(data.videoId),
      watchedAt: toDate(data.watchedAt),
      isSharedWithFollowers: Boolean(data.isSharedWithFollowers),
    };
  });

  logs.sort((a, b) => b.watchedAt.getTime() - a.watchedAt.getTime());
  return logs;
}

function parseRatingHistory(
  rawHistory: unknown,
  fallbackScore: number,
  fallbackUpdatedAt: Date
): RatingHistoryEntry[] {
  if (Array.isArray(rawHistory) && rawHistory.length > 0) {
    return rawHistory
      .map((item) => {
        const rec = item as { score?: unknown; updatedAt?: unknown };
        return {
          score: Number(rec.score ?? fallbackScore),
          updatedAt: toDate(rec.updatedAt),
        };
      })
      .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime());
  }
  return [{ score: fallbackScore, updatedAt: fallbackUpdatedAt }];
}

export async function fetchUserRating(userId: string, videoId: string): Promise<UserRating | null> {
  if (!db) return null;
  const ratingId = `${userId}_${videoId}`;
  const snap = await getDoc(doc(db, "ratings", ratingId));
  if (!snap.exists()) return null;
  const data = snap.data();
  const score = Number(data.score);
  const updatedAt = toDate(data.updatedAt);
  return {
    id: snap.id,
    userId: String(data.userId),
    videoId: String(data.videoId),
    score,
    updatedAt,
    ratingHistory: parseRatingHistory(data.ratingHistory, score, updatedAt),
  };
}

export async function saveUserRating(
  userId: string,
  videoId: string,
  score: number
): Promise<UserRating | null> {
  if (!db) return null;
  const clamped = Math.max(0, Math.min(10, Math.round(score)));
  const ratingId = `${userId}_${videoId}`;
  const ref = doc(db, "ratings", ratingId);

  const existingSnap = await getDoc(ref);
  let rawHistory: Array<{ score: number; updatedAt: Timestamp }> = [];
  if (existingSnap.exists()) {
    const prev = existingSnap.data();
    if (Array.isArray(prev.ratingHistory) && prev.ratingHistory.length > 0) {
      rawHistory = prev.ratingHistory.map((entry: { score?: unknown; updatedAt?: unknown }) => ({
        score: Number(entry.score ?? prev.score),
        updatedAt:
          entry.updatedAt instanceof Timestamp
            ? entry.updatedAt
            : Timestamp.fromDate(toDate(entry.updatedAt)),
      }));
    } else if (typeof prev.score === "number") {
      rawHistory = [
        {
          score: prev.score,
          updatedAt:
            prev.updatedAt instanceof Timestamp
              ? prev.updatedAt
              : Timestamp.fromDate(toDate(prev.updatedAt)),
        },
      ];
    }
  }

  const nowTs = Timestamp.now();
  const lastEntry = rawHistory[rawHistory.length - 1];
  if (!lastEntry || lastEntry.score !== clamped) {
    rawHistory.push({ score: clamped, updatedAt: nowTs });
  }

  await setDoc(ref, {
    userId,
    videoId,
    score: clamped,
    updatedAt: serverTimestamp(),
    ratingHistory: rawHistory,
  });

  return {
    id: ratingId,
    userId,
    videoId,
    score: clamped,
    updatedAt: nowTs.toDate(),
    ratingHistory: rawHistory.map((h) => ({
      score: h.score,
      updatedAt: h.updatedAt.toDate(),
    })),
  };
}

export async function clearUserRating(userId: string, videoId: string): Promise<void> {
  if (!db) return;
  const ratingId = `${userId}_${videoId}`;
  await deleteDoc(doc(db, "ratings", ratingId));
}

export async function fetchVideoNotes(userId: string, videoId: string): Promise<VideoNote[]> {
  if (!db) return [];
  const q = query(
    collection(db, "notes"),
    where("userId", "==", userId),
    where("videoId", "==", videoId)
  );
  const snap = await getDocs(q);
  const notes: VideoNote[] = snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      userId: String(data.userId),
      videoId: String(data.videoId),
      content: String(data.content || ""),
      visibility: data.visibility === "followers_only" ? "followers_only" : "only_me",
      videoTimestampSec:
        typeof data.videoTimestampSec === "number" ? data.videoTimestampSec : null,
      ratingSnapshot:
        typeof data.ratingSnapshot === "number" ? data.ratingSnapshot : null,
      createdAt: toDate(data.createdAt),
    };
  });

  notes.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return notes;
}

export async function addVideoNote(params: {
  userId: string;
  videoId: string;
  content: string;
  visibility: NoteVisibility;
  videoTimestampSec: number | null;
  ratingSnapshot?: number | null;
}): Promise<VideoNote | null> {
  if (!db) return null;
  const trimmed = params.content.trim();
  if (!trimmed) return null;

  const snapshot =
    typeof params.ratingSnapshot === "number" ? params.ratingSnapshot : null;

  const docRef = await addDoc(collection(db, "notes"), {
    userId: params.userId,
    videoId: params.videoId,
    content: trimmed,
    visibility: params.visibility,
    videoTimestampSec: params.videoTimestampSec,
    ratingSnapshot: snapshot,
    createdAt: serverTimestamp(),
  });

  return {
    id: docRef.id,
    userId: params.userId,
    videoId: params.videoId,
    content: trimmed,
    visibility: params.visibility,
    videoTimestampSec: params.videoTimestampSec,
    ratingSnapshot: snapshot,
    createdAt: new Date(),
  };
}

export async function deleteVideoNote(noteId: string): Promise<void> {
  if (!db) return;
  await deleteDoc(doc(db, "notes", noteId));
}

export async function fetchRecentWatchedVideos(userId: string): Promise<VideoMetadata[]> {
  if (!db) return [];
  const q = query(
    collection(db, "watch_logs"),
    where("userId", "==", userId),
    limit(50)
  );
  const snap = await getDocs(q);
  const sorted = snap.docs
    .map((d) => ({
      videoId: String(d.data().videoId),
      watchedAt: toDate(d.data().watchedAt),
    }))
    .sort((a, b) => b.watchedAt.getTime() - a.watchedAt.getTime());

  const uniqueIds: string[] = [];
  for (const item of sorted) {
    if (!uniqueIds.includes(item.videoId)) {
      uniqueIds.push(item.videoId);
    }
    if (uniqueIds.length >= 6) break;
  }

  const results = await Promise.all(
    uniqueIds.map((id) => getOrFetchVideoMetadata(id, true))
  );
  return results;
}
