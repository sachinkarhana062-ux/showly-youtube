// Passively tracks active YouTube playback >= 30s on youtube.com/watch
// and notifies background.js to log the watch into Showly Firestore.

(() => {
  const WATCH_THRESHOLD_SEC = 30;
  let currentVideoId = null;
  let activeSeconds = 0;
  let loggedThisSession = false;
  let tickTimer = null;

  function getVideoIdFromUrl() {
    try {
      const url = new URL(window.location.href);
      if (url.pathname === "/watch") {
        const v = url.searchParams.get("v");
        if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      }
      const shortsMatch = url.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{11})/);
      if (shortsMatch) return shortsMatch[1];
    } catch {
      // Ignore malformed URLs
    }
    return null;
  }

  function extractMetadata(videoId) {
    const titleEl =
      document.querySelector("h1.ytd-watch-metadata yt-formatted-string") ||
      document.querySelector("h1.title");
    const rawTitle =
      (titleEl && titleEl.textContent ? titleEl.textContent.trim() : "") ||
      document.title.replace(/\s*-\s*YouTube$/i, "").trim() ||
      `YouTube Video (${videoId})`;

    const channelEl =
      document.querySelector("#owner ytd-channel-name a") ||
      document.querySelector("ytd-video-owner-renderer #channel-name a");
    const authorName =
      (channelEl && channelEl.textContent ? channelEl.textContent.trim() : "") ||
      "YouTube";

    return {
      videoId,
      title: rawTitle.slice(0, 280),
      authorName: authorName.slice(0, 180),
    };
  }

  function resetSession(nextId) {
    currentVideoId = nextId;
    activeSeconds = 0;
    loggedThisSession = false;
  }

  function startTicking() {
    if (tickTimer) return;
    tickTimer = setInterval(() => {
      const vid = getVideoIdFromUrl();
      if (!vid) {
        if (currentVideoId !== null) resetSession(null);
        return;
      }
      if (vid !== currentVideoId) {
        resetSession(vid);
        return;
      }
      if (loggedThisSession) return;

      const videoEl = document.querySelector("video.html5-main-video");
      if (!videoEl || videoEl.paused || videoEl.ended || videoEl.readyState < 2) {
        return;
      }

      activeSeconds += 1;
      if (activeSeconds >= WATCH_THRESHOLD_SEC) {
        loggedThisSession = true;
        const meta = extractMetadata(vid);
        chrome.runtime.sendMessage({
          type: "SHOWLY_LOG_WATCH",
          payload: meta,
        });
      }
    }, 1000);
  }

  window.addEventListener("yt-navigate-finish", () => {
    const vid = getVideoIdFromUrl();
    if (vid !== currentVideoId) resetSession(vid);
  });

  resetSession(getVideoIdFromUrl());
  startTicking();
})();
