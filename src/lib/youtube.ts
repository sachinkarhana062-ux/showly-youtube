const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extracts an 11-character YouTube video ID from a URL, raw ID, or Share Target text.
 */
export function extractYouTubeVideoId(rawInput: string | null | undefined): string | null {
  if (!rawInput) return null;
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (VIDEO_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  // Android Share Target often puts the URL inside a longer `text` string
  const urlMatch = trimmed.match(/https?:\/\/[^\s]+/i);
  const candidate = urlMatch ? urlMatch[0] : trimmed;

  try {
    const parsed = new URL(
      candidate.startsWith("http://") || candidate.startsWith("https://")
        ? candidate
        : `https://${candidate}`
    );
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

    if (host === "youtu.be") {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id && VIDEO_ID_REGEX.test(id) ? id : null;
    }

    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
      const vParam = parsed.searchParams.get("v");
      if (vParam && VIDEO_ID_REGEX.test(vParam)) {
        return vParam;
      }

      const segments = parsed.pathname.split("/").filter(Boolean);
      const pathPrefixes = ["shorts", "embed", "live", "v"];
      if (segments.length >= 2 && pathPrefixes.includes(segments[0])) {
        const id = segments[1];
        return VIDEO_ID_REGEX.test(id) ? id : null;
      }
    }
  } catch {
    // Fallback regex for malformed URL strings
    const fallback = trimmed.match(/(?:v=|\/shorts\/|\/embed\/|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (fallback?.[1] && VIDEO_ID_REGEX.test(fallback[1])) {
      return fallback[1];
    }
  }

  return null;
}

/**
 * Resolves a video ID from URL search params (including PWA Share Target fields).
 */
export function extractVideoIdFromSearchParams(params: {
  get(name: string): string | null;
}): string | null {
  const candidates = [
    params.get("v"),
    params.get("url"),
    params.get("text"),
    params.get("title"),
  ];
  for (const candidate of candidates) {
    const id = extractYouTubeVideoId(candidate);
    if (id) return id;
  }
  return null;
}

export function getYouTubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export function getFallbackThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
}

export function formatPlaybackSeconds(totalSeconds: number | null): string | null {
  if (totalSeconds === null || !Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return null;
  }
  const whole = Math.floor(totalSeconds);
  const hrs = Math.floor(whole / 3600);
  const mins = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}
