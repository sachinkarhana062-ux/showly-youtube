import { getYouTubeWatchUrl } from "@/lib/youtube";
import type { VaultVideoEntry } from "@/types";

export function buildVaultJson(entries: VaultVideoEntry[]): string {
  const payload = {
    exportedAt: new Date().toISOString(),
    totalVideos: entries.length,
    entries: entries.map((entry) => ({
      videoId: entry.videoId,
      url: getYouTubeWatchUrl(entry.videoId),
      title: entry.title,
      authorName: entry.authorName,
      rating: entry.rating,
      ratingHistory: entry.ratingHistory.map((h) => ({
        score: h.score,
        updatedAt: h.updatedAt.toISOString(),
      })),
      watchCount: entry.watchCount,
      firstWatchedAt: entry.firstWatchedAt?.toISOString() || null,
      lastWatchedAt: entry.lastWatchedAt?.toISOString() || null,
      watchDates: entry.watchLogs.map((l) => l.watchedAt.toISOString()),
      tags: entry.tags.map((t) => ({
        slug: t.categorySlug,
        label: t.categoryLabel,
        scope: t.scope,
        shortNote: t.shortNote,
      })),
      notes: entry.notes.map((n) => ({
        createdAt: n.createdAt.toISOString(),
        visibility: n.visibility,
        videoTimestampSec: n.videoTimestampSec,
        ratingSnapshot: n.ratingSnapshot ?? null,
        content: n.content,
      })),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function buildVaultMarkdown(entries: VaultVideoEntry[]): string {
  const lines: string[] = [
    "# Showly for YouTube — Personal Memory Vault Backup",
    `Exported: ${new Date().toLocaleString()}`,
    `Total Videos: ${entries.length}`,
    "",
  ];

  for (const entry of entries) {
    lines.push(`## ${entry.title}`);
    lines.push(`- **Creator:** ${entry.authorName}`);
    lines.push(`- **Link:** ${getYouTubeWatchUrl(entry.videoId)}`);
    lines.push(
      `- **Personal Rating:** ${entry.rating !== null ? `${entry.rating}/10` : "Unrated"}`
    );
    if (entry.ratingHistory.length > 1) {
      const historyLine = entry.ratingHistory
        .map((h) => `${h.score}/10 (${h.updatedAt.toLocaleDateString()})`)
        .join(" → ");
      lines.push(`- **Rating Evolution:** ${historyLine}`);
    }
    lines.push(`- **Watched:** ${entry.watchCount} time(s)`);
    if (entry.lastWatchedAt) {
      lines.push(`- **Last Watched:** ${entry.lastWatchedAt.toLocaleString()}`);
    }
    if (entry.tags.length > 0) {
      const tagStr = entry.tags
        .map(
          (t) =>
            `c/${t.categorySlug} [${t.scope}]${t.shortNote ? ` ("${t.shortNote}")` : ""}`
        )
        .join(", ");
      lines.push(`- **Categories:** ${tagStr}`);
    }
    if (entry.notes.length > 0) {
      lines.push("- **Notes:**");
      for (const note of entry.notes) {
        const snap =
          typeof note.ratingSnapshot === "number"
            ? ` | Rating then: ${note.ratingSnapshot}/10`
            : "";
        lines.push(
          `  - *${note.createdAt.toLocaleString()}* (${note.visibility === "only_me" ? "Private" : "Followers"}${snap}): ${note.content.replace(/\r?\n/g, " ")}`
        );
      }
    }
    lines.push("");
  }

  return lines.join("\n");
}

export function downloadVaultBackup(
  entries: VaultVideoEntry[],
  format: "json" | "markdown"
): void {
  const dateTag = new Date().toISOString().slice(0, 10);
  const content =
    format === "json" ? buildVaultJson(entries) : buildVaultMarkdown(entries);
  const mime =
    format === "json" ? "application/json;charset=utf-8" : "text/markdown;charset=utf-8";
  const ext = format === "json" ? "json" : "md";

  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `showly-vault-${dateTag}.${ext}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
