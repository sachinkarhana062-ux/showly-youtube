"use client";

import React from "react";
import { Lock, UserCheck, Users } from "lucide-react";
import type { UserPrivacyMode } from "@/types";

interface PrivacyRemarkBadgeProps {
  privacyMode: UserPrivacyMode;
  selectedCount?: number;
  compact?: boolean;
}

export function PrivacyRemarkBadge({
  privacyMode,
  selectedCount = 0,
  compact = false,
}: PrivacyRemarkBadgeProps) {
  if (privacyMode === "private") {
    return (
      <span
        title="Only you can view your ratings, notes, and watch history."
        className="inline-flex items-center gap-1 rounded-full border border-zinc-700/80 bg-zinc-900 px-2.5 py-0.5 text-[10px] font-semibold text-zinc-300"
      >
        <Lock className="h-2.5 w-2.5 text-zinc-400" />
        <span>{compact ? "Private" : "Private Profile"}</span>
      </span>
    );
  }

  if (privacyMode === "selected_only") {
    return (
      <span
        title="Only selected accepted followers can see your shared activity."
        className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200"
      >
        <UserCheck className="h-2.5 w-2.5 text-amber-300" />
        <span>
          {compact
            ? `Selected (${selectedCount})`
            : `Selected Friends Only (${selectedCount})`}
        </span>
      </span>
    );
  }

  return (
    <span
      title="Accepted followers can see your ratings, follower-only notes, and shared watches."
      className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-200"
    >
      <Users className="h-2.5 w-2.5 text-emerald-300" />
      <span>{compact ? "All Followers" : "Visible to All Followers"}</span>
    </span>
  );
}
