import { getFallbackThumbnailUrl } from "@/lib/youtube";

export interface YouTubeLibraryVideo {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
  publishedAt: string;
}

export interface YouTubePlaylistSummary {
  id: string;
  title: string;
  itemCount: number;
  thumbnailUrl: string;
}

async function ytApiFetch<T>(url: string, accessToken: string): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    let detail = `YouTube API error (${res.status})`;
    try {
      const errBody = (await res.json()) as {
        error?: { message?: string };
      };
      if (errBody?.error?.message) {
        detail = errBody.error.message;
      }
    } catch {
      // Keep default error message
    }
    const err = new Error(detail) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return (await res.json()) as T;
}

function pickThumb(
  thumbnails:
    | {
        medium?: { url?: string };
        high?: { url?: string };
        default?: { url?: string };
      }
    | undefined,
  videoId: string
): string {
  return (
    thumbnails?.medium?.url ||
    thumbnails?.high?.url ||
    thumbnails?.default?.url ||
    getFallbackThumbnailUrl(videoId)
  );
}

/**
 * Fetches the user's Liked Videos from YouTube Data API v3.
 */
export async function fetchLikedYouTubeVideos(
  accessToken: string
): Promise<YouTubeLibraryVideo[]> {
  const data = await ytApiFetch<{
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        channelTitle?: string;
        publishedAt?: string;
        thumbnails?: {
          medium?: { url?: string };
          high?: { url?: string };
          default?: { url?: string };
        };
      };
    }>;
  }>(
    "https://www.googleapis.com/youtube/v3/videos?part=snippet&myRating=like&maxResults=24",
    accessToken
  );

  return (data.items || [])
    .filter((item) => Boolean(item.id))
    .map((item) => ({
      videoId: item.id,
      title: item.snippet?.title || "YouTube Video",
      channelTitle: item.snippet?.channelTitle || "YouTube",
      thumbnailUrl: pickThumb(item.snippet?.thumbnails, item.id),
      publishedAt: item.snippet?.publishedAt || "",
    }));
}

/**
 * Fetches the user's custom playlists from YouTube Data API v3.
 */
export async function fetchMyYouTubePlaylists(
  accessToken: string
): Promise<YouTubePlaylistSummary[]> {
  const data = await ytApiFetch<{
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        thumbnails?: {
          medium?: { url?: string };
          default?: { url?: string };
        };
      };
      contentDetails?: { itemCount?: number };
    }>;
  }>(
    "https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&mine=true&maxResults=24",
    accessToken
  );

  return (data.items || []).map((pl) => ({
    id: pl.id,
    title: pl.snippet?.title || "Untitled Playlist",
    itemCount: Number(pl.contentDetails?.itemCount || 0),
    thumbnailUrl:
      pl.snippet?.thumbnails?.medium?.url ||
      pl.snippet?.thumbnails?.default?.url ||
      "",
  }));
}

export async function fetchYouTubePlaylistVideos(
  accessToken: string,
  playlistId: string
): Promise<YouTubeLibraryVideo[]> {
  const data = await ytApiFetch<{
    items?: Array<{
      snippet?: {
        title?: string;
        videoOwnerChannelTitle?: string;
        channelTitle?: string;
        publishedAt?: string;
        resourceId?: { videoId?: string };
        thumbnails?: {
          medium?: { url?: string };
          high?: { url?: string };
          default?: { url?: string };
        };
      };
    }>;
  }>(
    `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${encodeURIComponent(playlistId)}&maxResults=24`,
    accessToken
  );

  return (data.items || [])
    .filter((item) => Boolean(item.snippet?.resourceId?.videoId))
    .map((item) => {
      const vid = item.snippet!.resourceId!.videoId!;
      return {
        videoId: vid,
        title: item.snippet?.title || "YouTube Video",
        channelTitle:
          item.snippet?.videoOwnerChannelTitle ||
          item.snippet?.channelTitle ||
          "YouTube",
        thumbnailUrl: pickThumb(item.snippet?.thumbnails, vid),
        publishedAt: item.snippet?.publishedAt || "",
      };
    });
}

/**
 * Fetches recent uploads from the user's subscribed YouTube channels
 * using low-quota `subscriptions.list` + `channels.list` + `playlistItems.list`.
 */
export async function fetchSubscriptionsRecentVideos(
  accessToken: string
): Promise<YouTubeLibraryVideo[]> {
  const subsData = await ytApiFetch<{
    items?: Array<{
      snippet?: { resourceId?: { channelId?: string } };
    }>;
  }>(
    "https://www.googleapis.com/youtube/v3/subscriptions?part=snippet&mine=true&maxResults=12",
    accessToken
  );

  const channelIds = (subsData.items || [])
    .map((s) => s.snippet?.resourceId?.channelId || "")
    .filter(Boolean);

  if (channelIds.length === 0) return [];

  const channelsData = await ytApiFetch<{
    items?: Array<{
      contentDetails?: { relatedPlaylists?: { uploads?: string } };
    }>;
  }>(
    `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${encodeURIComponent(channelIds.join(","))}`,
    accessToken
  );

  const uploadPlaylists = (channelsData.items || [])
    .map((c) => c.contentDetails?.relatedPlaylists?.uploads || "")
    .filter(Boolean)
    .slice(0, 8);

  const perChannel = await Promise.allSettled(
    uploadPlaylists.map((plId) =>
      ytApiFetch<{
        items?: Array<{
          snippet?: {
            title?: string;
            channelTitle?: string;
            publishedAt?: string;
            resourceId?: { videoId?: string };
            thumbnails?: {
              medium?: { url?: string };
              default?: { url?: string };
            };
          };
        }>;
      }>(
        `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${encodeURIComponent(plId)}&maxResults=3`,
        accessToken
      )
    )
  );

  const allVideos: YouTubeLibraryVideo[] = [];
  for (const res of perChannel) {
    if (res.status !== "fulfilled") continue;
    for (const item of res.value.items || []) {
      const vid = item.snippet?.resourceId?.videoId;
      if (!vid) continue;
      allVideos.push({
        videoId: vid,
        title: item.snippet?.title || "YouTube Video",
        channelTitle: item.snippet?.channelTitle || "YouTube",
        thumbnailUrl: pickThumb(item.snippet?.thumbnails, vid),
        publishedAt: item.snippet?.publishedAt || "",
      });
    }
  }

  allVideos.sort(
    (a, b) =>
      new Date(b.publishedAt || 0).getTime() -
      new Date(a.publishedAt || 0).getTime()
  );

  const seen = new Set<string>();
  return allVideos.filter((v) => {
    if (seen.has(v.videoId)) return false;
    seen.add(v.videoId);
    return true;
  });
}
