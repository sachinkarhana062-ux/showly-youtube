import { strFromU8, unzipSync } from "fflate";
import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  extractYouTubeVideoId,
  getFallbackThumbnailUrl,
  getYouTubeWatchUrl,
} from "@/lib/youtube";

export interface ParsedTakeoutWatch {
  videoId: string;
  title: string;
  authorName: string;
  watchedAt: Date;
}

function cleanVideoTitle(rawTitle: string, videoId: string): string {
  const stripped = rawTitle.replace(/^Watched\s+/i, "").trim();
  if (!stripped || stripped.startsWith("http")) {
    return `YouTube Video (${videoId})`;
  }
  return stripped.slice(0, 280);
}

function parseJsonTakeout(raw: string): ParsedTakeoutWatch[] {
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error("Expected a JSON array in watch-history.json.");
  }

  const results: ParsedTakeoutWatch[] = [];
  for (const item of parsed) {
    if (typeof item !== "object" || item === null) continue;
    const rec = item as {
      title?: unknown;
      titleUrl?: unknown;
      time?: unknown;
      subtitles?: Array<{ name?: unknown }>;
    };

    const url = typeof rec.titleUrl === "string" ? rec.titleUrl : "";
    const videoId = extractYouTubeVideoId(url);
    if (!videoId) continue;

    const watchedAt =
      typeof rec.time === "string" ? new Date(rec.time) : new Date();
    if (Number.isNaN(watchedAt.getTime())) continue;

    const rawTitle = typeof rec.title === "string" ? rec.title : "";
    const authorRaw =
      Array.isArray(rec.subtitles) && rec.subtitles[0]?.name
        ? String(rec.subtitles[0].name).trim()
        : "YouTube";

    results.push({
      videoId,
      title: cleanVideoTitle(rawTitle, videoId),
      authorName: (authorRaw || "YouTube").slice(0, 180),
      watchedAt,
    });
  }

  return results;
}

function parseHtmlTakeout(raw: string): ParsedTakeoutWatch[] {
  if (typeof DOMParser === "undefined") {
    throw new Error("HTML Takeout parsing requires a browser environment.");
  }

  const doc = new DOMParser().parseFromString(raw, "text/html");
  const cells = Array.from(doc.querySelectorAll(".content-cell"));
  const results: ParsedTakeoutWatch[] = [];

  for (const cell of cells) {
    const links = Array.from(cell.querySelectorAll("a[href]"));
    const videoLink = links.find((a) => {
      const href = a.getAttribute("href") || "";
      return Boolean(extractYouTubeVideoId(href));
    });
    if (!videoLink) continue;

    const videoId = extractYouTubeVideoId(videoLink.getAttribute("href"));
    if (!videoId) continue;

    const rawTitle = (videoLink.textContent || "").trim();
    const channelLink = links.find((a) => {
      const href = a.getAttribute("href") || "";
      return href.includes("/channel/") || href.includes("/@");
    });
    const authorName = (channelLink?.textContent || "YouTube").trim().slice(0, 180);

    // Extract timestamp from text nodes inside cell
    const cellText = (cell.textContent || "").replace(/\s+/g, " ").trim();
    const dateMatch = cellText.match(
      /([A-Z][a-z]{2}\s+\d{1,2},\s+\d{4},\s+\d{1,2}:\d{2}:\d{2}\s*(?:AM|PM)?(?:\s+[A-Z]{2,5})?)/i
    );
    const parsedDate = dateMatch ? new Date(dateMatch[1]) : new Date();
    const watchedAt = Number.isNaN(parsedDate.getTime())
      ? new Date()
      : parsedDate;

    results.push({
      videoId,
      title: cleanVideoTitle(rawTitle, videoId),
      authorName: authorName || "YouTube",
      watchedAt,
    });
  }

  return results;
}

export function parseGoogleTakeoutHistory(
  fileName: string,
  content: string
): ParsedTakeoutWatch[] {
  const lower = fileName.toLowerCase();
  const trimmed = content.trim();
  const list =
    lower.endsWith(".json") || trimmed.startsWith("[")
      ? parseJsonTakeout(trimmed)
      : parseHtmlTakeout(trimmed);

  list.sort((a, b) => b.watchedAt.getTime() - a.watchedAt.getTime());
  return list;
}

export async function parseTakeoutFile(
  file: File
): Promise<ParsedTakeoutWatch[]> {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith(".zip")) {
    const text = await file.text();
    return parseGoogleTakeoutHistory(file.name, text);
  }

  const buffer = new Uint8Array(await file.arrayBuffer());
  const archive = unzipSync(buffer);
  const entryNames = Object.keys(archive);

  const jsonName =
    entryNames.find((n) => /watch-history\.json$/i.test(n)) ||
    entryNames.find(
      (n) => n.toLowerCase().endsWith(".json") && n.toLowerCase().includes("history")
    );
  if (jsonName) {
    return parseGoogleTakeoutHistory(jsonName, strFromU8(archive[jsonName]));
  }

  const htmlName =
    entryNames.find((n) => /watch-history\.html?$/i.test(n)) ||
    entryNames.find(
      (n) =>
        (n.toLowerCase().endsWith(".html") || n.toLowerCase().endsWith(".htm")) &&
        n.toLowerCase().includes("history")
    );
  if (htmlName) {
    return parseGoogleTakeoutHistory(htmlName, strFromU8(archive[htmlName]));
  }

  throw new Error(
    "No watch-history.json or watch-history.html found inside that Takeout ZIP."
  );
}

export async function importTakeoutEntriesToFirestore(params: {
  uid: string;
  entries: ParsedTakeoutWatch[];
  maxEntries: number;
  onProgress?: (done: number, total: number) => void;
}): Promise<{ importedCount: number; skippedDuplicates: number }> {
  if (!db) throw new Error("Firebase is not configured.");
  const firestore = db;

  const targetSlice =
    params.maxEntries > 0
      ? params.entries.slice(0, params.maxEntries)
      : params.entries;

  // Dedupe against existing user watch_logs by (videoId + minute bucket)
  const existingSnap = await getDocs(
    query(collection(firestore, "watch_logs"), where("userId", "==", params.uid))
  );
  const existingKeys = new Set<string>();
  for (const d of existingSnap.docs) {
    const data = d.data();
    const vid = String(data.videoId || "");
    const ts =
      data.watchedAt instanceof Timestamp
        ? data.watchedAt.toDate()
        : new Date();
    const minuteKey = `${vid}_${Math.floor(ts.getTime() / 60000)}`;
    existingKeys.add(minuteKey);
  }

  const toImport: ParsedTakeoutWatch[] = [];
  let skippedDuplicates = 0;

  for (const entry of targetSlice) {
    const key = `${entry.videoId}_${Math.floor(entry.watchedAt.getTime() / 60000)}`;
    if (existingKeys.has(key)) {
      skippedDuplicates += 1;
      continue;
    }
    existingKeys.add(key);
    toImport.push(entry);
  }

  // Unique video metadata docs to cache alongside logs
  const uniqueVideos = new Map<string, ParsedTakeoutWatch>();
  for (const item of toImport) {
    if (!uniqueVideos.has(item.videoId)) {
      uniqueVideos.set(item.videoId, item);
    }
  }

  // Batch write video metadata docs (up to 400 per batch)
  const videoList = Array.from(uniqueVideos.values());
  for (let i = 0; i < videoList.length; i += 400) {
    const chunk = videoList.slice(i, i + 400);
    const batch = writeBatch(firestore);
    for (const v of chunk) {
      batch.set(
        doc(firestore, "videos", v.videoId),
        {
          videoId: v.videoId,
          title: v.title,
          authorName: v.authorName,
          thumbnailUrl: getFallbackThumbnailUrl(v.videoId),
          watchUrl: getYouTubeWatchUrl(v.videoId),
          cachedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    await batch.commit();
  }

  // Batch write watch_logs (up to 400 per batch)
  const total = toImport.length;
  let done = 0;
  params.onProgress?.(0, total);

  for (let i = 0; i < toImport.length; i += 400) {
    const chunk = toImport.slice(i, i + 400);
    const batch = writeBatch(firestore);
    for (const item of chunk) {
      const logRef = doc(collection(firestore, "watch_logs"));
      batch.set(logRef, {
        userId: params.uid,
        videoId: item.videoId,
        watchedAt: Timestamp.fromDate(item.watchedAt),
        isSharedWithFollowers: false,
      });
    }
    await batch.commit();
    done += chunk.length;
    params.onProgress?.(done, total);
  }

  return { importedCount: done, skippedDuplicates };
}
