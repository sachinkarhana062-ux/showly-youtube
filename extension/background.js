// Showly Extension Background Service Worker
// Refreshes Firebase Auth ID tokens and writes watch_logs + videos via Firestore REST API.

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

async function syncWatchToFirestore({ videoId, title, authorName }) {
  const stored = await chrome.storage.local.get(["showlyAuth", "syncCount"]);
  const authData = stored.showlyAuth;
  if (!authData || !authData.uid || !authData.refreshToken || !authData.projectId) {
    return;
  }

  const idToken = await getFreshIdToken(authData);
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(authData.projectId)}/databases/(default)/documents`;
  const nowIso = new Date().toISOString();

  // 1. Upsert cached video metadata in videos/{videoId}
  await fetch(`${baseUrl}/videos/${encodeURIComponent(videoId)}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${idToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      fields: {
        videoId: { stringValue: videoId },
        title: { stringValue: title || `YouTube Video (${videoId})` },
        authorName: { stringValue: authorName || "YouTube" },
        thumbnailUrl: { stringValue: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` },
        watchUrl: { stringValue: `https://www.youtube.com/watch?v=${videoId}` },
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
        videoId: { stringValue: videoId },
        watchedAt: { timestampValue: nowIso },
        isSharedWithFollowers: { booleanValue: false },
      },
    }),
  });

  if (logRes.ok) {
    const nextCount = Number(stored.syncCount || 0) + 1;
    await chrome.storage.local.set({
      syncCount: nextCount,
      lastSynced: {
        videoId,
        title,
        syncedAt: nowIso,
      },
    });
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "SHOWLY_SAVE_AUTH" && msg.payload) {
    chrome.storage.local.set({ showlyAuth: msg.payload }).then(() => {
      sendResponse({ ok: true });
    });
    return true;
  }

  if (msg?.type === "SHOWLY_LOG_WATCH" && msg.payload?.videoId) {
    syncWatchToFirestore(msg.payload)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  return false;
});
