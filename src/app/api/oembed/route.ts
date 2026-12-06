import { NextRequest, NextResponse } from "next/server";

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export async function GET(req: NextRequest) {
  const videoId = req.nextUrl.searchParams.get("videoId")?.trim() || "";

  if (!VIDEO_ID_REGEX.test(videoId)) {
    return NextResponse.json({ error: "Invalid videoId" }, { status: 400 });
  }

  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;

  try {
    const response = await fetch(oembedUrl, {
      cache: "no-store",
      headers: {
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: `YouTube oEmbed returned ${response.status}` },
        { status: response.status === 404 ? 404 : 502 }
      );
    }

    const data = (await response.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };

    return NextResponse.json(
      {
        videoId,
        title: data.title || "YouTube Video",
        authorName: data.author_name || "YouTube",
        thumbnailUrl:
          data.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      },
      {
        headers: {
          "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        },
      }
    );
  } catch {
    return NextResponse.json({ error: "Failed to reach YouTube oEmbed" }, { status: 502 });
  }
}
