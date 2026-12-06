// Showly Extension Background Service Worker (v1.1.0)
// Syncs active 30s+ YouTube playback AND cross-device Google Chrome Sync history
// directly to the user's Firestore Showly Memory Vault.

const ALARM_NAME = "showly-history-sync";
const DELAYED_VISIT_ALARM = "showly-visit-sync";
const MAX_STORED_KEYS = 2000;

function extractVideoIdFromUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    const host = url.hostname.toLowerCase();
    if (host === "youtu.be" || host.endsWith(".youtu.be")) {
      const seg = url.pathname.split("/").filter(Boolean)[0] || "";
      return /^[a-zA-Z0-9_-]{11}$/.test(seg) ? seg : null;
    }
    if (
      host === "youtube.com" ||
      host.endsWith(".youtube.com") ||
      host === "youtube-nocookie.com"
    ) {
      if (url.pathname === "/watch") {
        const v = url.searchParams.get("v") || "";
        return /^[a-zA-Z0-9_-]{11}$/.test(v) ? v : null;
      }
      const match = url.pathname.match(
        /^\/(?:shorts|embed|live|v)\/([a-zA-Z0-9_-]{11})/
      );
      if (match) return match[1];
    }
  } catch {
    // Ignore invalid URLs
  }
  return null;
}

async function getFreshIdToken(authData) {
  const res = await fetch(
    `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(authData.apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(authData.refreshToken)}`,
    }
  );
  if (!res.ok) {
    throw new Error(`Token refresh failed (${res.status})`);
  }
  const data = await res.json();
  if (data.refresh_token && data.refresh_token !== authData.refreshToken) {
    await chrome.storage.local.set({
      showlyAuth: { ...authData, refreshToken: data.refresh_token },
    });
  }
  return data.id_token;
}

async function fetchOEmbedFallback(videoId, fallbackTitle) {
  const cleanFallback = String(fallbackTitle || "")
    .replace(/\s*-\s*YouTube(?:\s+Music)?$/i, "")
    .trim();
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${videoId}`
      )}&format=json`
    );
    if (res.ok) {
      const data = await res.json();
      return {
        title: (data.title || cleanFallback || `YouTube Video (${videoId})`).slice(0, 280),
        authorName: (data.author_name || "YouTube").slice(0, 180),
      };
    }
  } catch {
    // Fallback to title parsed from browser
  }
  return {
    title: (cleanFallback || `YouTube Video (${videoId})`).slice(0, 280),
    authorName: "YouTube",
  };
}

function makeMinuteKey(videoId, timestampMs) {
  return `${videoId}_${Math.floor(timestampMs / 60000)}`;
}

async function writeWatchEntry(authData, idToken, entry, syncedKeySet) {
  const tsMs = entry.watchedAtMs || Date.now();
  const minuteKey = makeMinuteKey(entry.videoId, tsMs);
  if (syncedKeySet.has(minuteKey)) {
    return false;
  }

  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    authData.projectId
  )}/databases/(default)/documents`;
  const watchedIso = new Date(tsMs).toISOString();
  const nowIso = new Date().toISOString();

  // 1. Upsert cached video metadata in videos/{videoId}
  await fetch(`${baseUrl}/videos/${encodeURIComponent(entry.videoId)}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${idToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      fields: {
        videoId: { stringValue: entry.videoId },
        title: { stringValue: entry.title || `YouTube Video (${entry.videoId})` },
        authorName: { stringValue: entry.authorName || "YouTube" },
        thumbnailUrl: {
          stringValue: `https://i.ytimg.com/vi/${entry.videoId}/hqdefault.jpg`,
        },
        watchUrl: {
          stringValue: `https://www.youtube.com/watch?v=${entry.videoId}`,
        },
        cachedAt: { timestampValue: nowIso },
      },
    }),
  });

  // 2. Append watch log in watch_logs
  const logRes = await fetch(`${baseUrl}/watch_logs`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${idToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      fields: {
        userId: { stringValue: authData.uid },
        videoId: { stringValue: entry.videoId },
        watchedAt: { timestampValue: watchedIso },
        isSharedWithFollowers: { booleanValue: false },
      },
    }),
  });

  if (!logRes.ok) {
    return false;
  }

  syncedKeySet.add(minuteKey);
  return true;
}

async function persistSyncStats(syncedKeySet, addedCount, lastEntry) {
  const stored = await chrome.storage.local.get(["syncCount"]);
  const nextCount = Number(stored.syncCount || 0) + addedCount;
  const trimmedKeys = Array.from(syncedKeySet).slice(-MAX_STORED_KEYS);
  const update = {
    syncCount: nextCount,
    syncedWatchKeys: trimmedKeys,
    lastHistorySyncAt: Date.now(),
  };
  if (lastEntry) {
    update.lastSynced = {
      videoId: lastEntry.videoId,
      title: lastEntry.title,
      syncedAt: new Date(lastEntry.watchedAtMs || Date.now()).toISOString(),
    };
  }
  await chrome.storage.local.set(update);
}

async function syncWatchToFirestore({ videoId, title, authorName }) {
  const stored = await chrome.storage.local.get([
    "showlyAuth",
    "syncedWatchKeys",
  ]);
  const authData = stored.showlyAuth;
  if (!authData?.uid || !authData?.refreshToken || !authData?.projectId) {
    return { ok: false, reason: "not_linked" };
  }

  const syncedKeySet = new Set(stored.syncedWatchKeys || []);
  const idToken = await getFreshIdToken(authData);
  const entry = {
    videoId,
    title: title || `YouTube Video (${videoId})`,
    authorName: authorName || "YouTube",
    watchedAtMs: Date.now(),
  };

  const written = await writeWatchEntry(authData, idToken, entry, syncedKeySet);
  if (written) {
    await persistSyncStats(syncedKeySet, 1, entry);
  }
  return { ok: true, imported: written ? 1 : 0 };
}

async function syncGoogleChromeHistory({ days = 30, limit = 150 } = {}) {
  const stored = await chrome.storage.local.get([
    "showlyAuth",
    "syncedWatchKeys",
    "lastHistorySyncAt",
  ]);
  const authData = stored.showlyAuth;
  if (!authData?.uid || !authData?.refreshToken || !authData?.projectId) {
    return { ok: false, imported: 0, skipped: 0, reason: "not_linked" };
  }

  const lookbackStart = stored.lastHistorySyncAt
    ? Math.max(Date.now() - days * 86400000, stored.lastHistorySyncAt - 3600000)
    : Date.now() - days * 86400000;

  const [ytItems, shortItems] = await Promise.all([
    chrome.history.search({
      text: "youtube.com",
      startTime: lookbackStart,
      maxResults: 600,
    }),
    chrome.history.search({
      text: "youtu.be",
      startTime: lookbackStart,
      maxResults: 200,
    }),
  ]);

  const syncedKeySet = new Set(stored.syncedWatchKeys || []);
  const candidates = [];
  const localSeenKeys = new Set();

  for (const item of [...ytItems, ...shortItems]) {
    if (!item.url || !item.lastVisitTime) continue;
    const videoId = extractVideoIdFromUrl(item.url);
    if (!videoId) continue;

    const minuteKey = makeMinuteKey(videoId, item.lastVisitTime);
    if (syncedKeySet.has(minuteKey) || localSeenKeys.has(minuteKey)) {
      continue;
    }
    localSeenKeys.add(minuteKey);
    candidates.push({
      videoId,
      rawTitle: item.title || "",
      watchedAtMs: item.lastVisitTime,
    });
  }

  candidates.sort((a, b) => b.watchedAtMs - a.watchedAtMs);
  const batch = candidates.slice(0, limit);
  if (batch.length === 0) {
    await chrome.storage.local.set({ lastHistorySyncAt: Date.now() });
    return { ok: true, imported: 0, skipped: candidates.length };
  }

  const idToken = await getFreshIdToken(authData);
  let imported = 0;
  let lastWritten = null;

  for (const item of batch) {
    const meta = await fetchOEmbedFallback(item.videoId, item.rawTitle);
    const fullEntry = {
      videoId: item.videoId,
      title: meta.title,
      authorName: meta.authorName,
      watchedAtMs: item.watchedAtMs,
    };
    const ok = await writeWatchEntry(authData, idToken, fullEntry, syncedKeySet);
    if (ok) {
      imported += 1;
      if (!lastWritten) lastWritten = fullEntry;
    }
  }

  await persistSyncStats(syncedKeySet, imported, lastWritten);
  return {
    ok: true,
    imported,
    skipped: candidates.length - imported,
  };
}

function ensureAlarmRegistered() {
  chrome.alarms.get(ALARM_NAME, (existing) => {
    if (!existing) {
      chrome.alarms.create(ALARM_NAME, { periodInMinutes: 15 });
    }
  });
}

chrome.runtime.onInstalled.addListener(() => {
  ensureAlarmRegistered();
});

chrome.runtime.onStartup.addListener(() => {
  ensureAlarmRegistered();
  void syncGoogleChromeHistory({ days: 7, limit: 60 });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME || alarm.name === DELAYED_VISIT_ALARM) {
    void syncGoogleChromeHistory({ days: 7, limit: 60 });
  }
});

chrome.history.onVisited.addListener((historyItem) => {
  if (!historyItem?.url) return;
  if (extractVideoIdFromUrl(historyItem.url)) {
    chrome.alarms.create(DELAYED_VISIT_ALARM, { delayInMinutes: 1 });
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "SHOWLY_SAVE_AUTH" && msg.payload) {
    chrome.storage.local
      .set({ showlyAuth: msg.payload })
      .then(() => {
        ensureAlarmRegistered();
        return syncGoogleChromeHistory({ days: 30, limit: 100 });
      })
      .then((syncRes) => sendResponse({ ok: true, syncRes }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (msg?.type === "SHOWLY_LOG_WATCH" && msg.payload?.videoId) {
    syncWatchToFirestore(msg.payload)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (msg?.type === "SHOWLY_SYNC_HISTORY_NOW") {
    syncGoogleChromeHistory({
      days: Number(msg.days || 90),
      limit: Number(msg.limit || 200),
    })
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  return false;
});
