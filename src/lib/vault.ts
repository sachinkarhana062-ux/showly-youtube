import { collection, getDocs, query, Timestamp, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { getOrFetchVideoMetadata } from "@/lib/firestore";
import type {
  RatingHistoryEntry,
  TagScope,
  UserVideoTag,
  VaultVideoEntry,
  VideoNote,
  WatchLog,
} from "@/types";

function toDate(value: unknown): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return new Date();
}

export function formatTimeGap(earlier: Date, later: Date): string {
  const diffMs = Math.max(0, later.getTime() - earlier.getTime());
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 60) {
    return minutes <= 1 ? "Moments later" : `${minutes} mins later`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return hours === 1 ? "1 hour later" : `${hours} hours later`;
  }
  const days = Math.floor(hours / 24);
  if (days < 14) {
    return days === 1 ? "1 day later" : `${days} days later`;
  }
  const weeks = Math.floor(days / 7);
  if (days < 45) {
    return weeks === 1 ? "1 week later" : `${weeks} weeks later`;
  }
  const months = Math.floor(days / 30);
  if (months < 12) {
    return months === 1 ? "1 month later" : `${months} months later`;
  }
  const years = Math.floor(days / 365);
  return years === 1 ? "1 year later" : `${years} years later`;
}

/**
 * Fetches all personal records (notes, ratings, watch_logs, user_video_tags)
 * strictly scoped to `uid`, groups by `videoId`, and hydrates video metadata.
 */
export async function fetchUserVaultEntries(uid: string): Promise<VaultVideoEntry[]> {
  if (!db) return [];

  const [notesSnap, ratingsSnap, logsSnap, tagsSnap] = await Promise.all([
    getDocs(query(collection(db, "notes"), where("userId", "==", uid))),
    getDocs(query(collection(db, "ratings"), where("userId", "==", uid))),
    getDocs(query(collection(db, "watch_logs"), where("userId", "==", uid))),
    getDocs(query(collection(db, "user_video_tags"), where("uid", "==", uid))),
  ]);

  const notesByVideo = new Map<string, VideoNote[]>();
  for (const d of notesSnap.docs) {
    const data = d.data();
    const videoId = String(data.videoId || "");
    if (!videoId) continue;
    const item: VideoNote = {
      id: d.id,
      userId: String(data.userId),
      videoId,
      content: String(data.content || ""),
      visibility: data.visibility === "followers_only" ? "followers_only" : "only_me",
      videoTimestampSec:
        typeof data.videoTimestampSec === "number" ? data.videoTimestampSec : null,
      ratingSnapshot:
        typeof data.ratingSnapshot === "number" ? data.ratingSnapshot : null,
      createdAt: toDate(data.createdAt),
    };
    const list = notesByVideo.get(videoId) || [];
    list.push(item);
    notesByVideo.set(videoId, list);
  }

  const ratingsByVideo = new Map<
    string,
    { score: number; history: RatingHistoryEntry[] }
  >();
  for (const d of ratingsSnap.docs) {
    const data = d.data();
    const videoId = String(data.videoId || "");
    if (!videoId || typeof data.score !== "number") continue;
    const updatedAt = toDate(data.updatedAt);
    let history: RatingHistoryEntry[] = [];
    if (Array.isArray(data.ratingHistory) && data.ratingHistory.length > 0) {
      history = data.ratingHistory
        .map((h: { score?: unknown; updatedAt?: unknown }) => ({
          score: Number(h.score ?? data.score),
          updatedAt: toDate(h.updatedAt),
        }))
        .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime());
    } else {
      history = [{ score: data.score, updatedAt }];
    }
    ratingsByVideo.set(videoId, { score: data.score, history });
  }

  const logsByVideo = new Map<string, WatchLog[]>();
  for (const d of logsSnap.docs) {
    const data = d.data();
    const videoId = String(data.videoId || "");
    if (!videoId) continue;
    const item: WatchLog = {
      id: d.id,
      userId: String(data.userId),
      videoId,
      watchedAt: toDate(data.watchedAt),
      isSharedWithFollowers: Boolean(data.isSharedWithFollowers),
    };
    const list = logsByVideo.get(videoId) || [];
    list.push(item);
    logsByVideo.set(videoId, list);
  }

  const tagsByVideo = new Map<string, UserVideoTag[]>();
  for (const d of tagsSnap.docs) {
    const data = d.data();
    const videoId = String(data.videoId || "");
    if (!videoId) continue;
    const scopeRaw = String(data.scope || "personal");
    const scope: TagScope =
      scopeRaw === "followers" || scopeRaw === "community" ? scopeRaw : "personal";
    const item: UserVideoTag = {
      id: d.id,
      uid: String(data.uid),
      videoId,
      categorySlug: String(data.categorySlug || ""),
      categoryLabel: String(data.categoryLabel || data.categorySlug || ""),
      scope,
      shortNote: String(data.shortNote || ""),
      createdAt: toDate(data.createdAt),
    };
    const list = tagsByVideo.get(videoId) || [];
    list.push(item);
    tagsByVideo.set(videoId, list);
  }

  const allVideoIds = Array.from(
    new Set([
      ...notesByVideo.keys(),
      ...ratingsByVideo.keys(),
      ...logsByVideo.keys(),
      ...tagsByVideo.keys(),
    ])
  );

  const metadataList = await Promise.all(
    allVideoIds.map((vid) => getOrFetchVideoMetadata(vid, true))
  );
  const metadataMap = new Map(metadataList.map((m) => [m.videoId, m]));

  const entries: VaultVideoEntry[] = allVideoIds.map((videoId) => {
    const meta = metadataMap.get(videoId);
    const notes = (notesByVideo.get(videoId) || []).sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime()
    );
    const watchLogs = (logsByVideo.get(videoId) || []).sort(
      (a, b) => a.watchedAt.getTime() - b.watchedAt.getTime()
    );
    const tags = (tagsByVideo.get(videoId) || []).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
    );
    const ratingRec = ratingsByVideo.get(videoId);
    const ratingHistory = ratingRec ? ratingRec.history : [];

    const hasRatingChange =
      ratingHistory.length >= 2 &&
      ratingHistory[0].score !== ratingHistory[ratingHistory.length - 1].score;

    return {
      videoId,
      title: meta?.title || `YouTube Video (${videoId})`,
      authorName: meta?.authorName || "YouTube",
      thumbnailUrl:
        meta?.thumbnailUrl || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      rating: ratingRec ? ratingRec.score : null,
      ratingHistory,
      notes,
      watchLogs,
      watchCount: watchLogs.length,
      firstWatchedAt: watchLogs[0]?.watchedAt || null,
      lastWatchedAt: watchLogs[watchLogs.length - 1]?.watchedAt || null,
      tags,
      hasEvolved: notes.length >= 2 || hasRatingChange || ratingHistory.length >= 2,
    };
  });

  // Default sort: most recent activity (last watched, latest note, or latest tag)
  entries.sort((a, b) => getEntryLatestActivityMs(b) - getEntryLatestActivityMs(a));
  return entries;
}

export function getEntryLatestActivityMs(entry: VaultVideoEntry): number {
  const candidates: number[] = [];
  if (entry.lastWatchedAt) candidates.push(entry.lastWatchedAt.getTime());
  const lastNote = entry.notes[entry.notes.length - 1];
  if (lastNote) candidates.push(lastNote.createdAt.getTime());
  const lastRating = entry.ratingHistory[entry.ratingHistory.length - 1];
  if (lastRating) candidates.push(lastRating.updatedAt.getTime());
  const firstTag = entry.tags[0];
  if (firstTag) candidates.push(firstTag.createdAt.getTime());
  return candidates.length > 0 ? Math.max(...candidates) : 0;
}
