export type NoteVisibility = "only_me" | "followers_only";

export type TagScope = "personal" | "followers" | "community";

export type TagVoteValue = 1 | -1;

export type UserPrivacyMode = "all_followers" | "selected_only" | "private";

export type FollowStatus = "pending" | "accepted";

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  photoURL: string;
  privacyMode: UserPrivacyMode;
  selectedViewerUids: string[];
  shareWatchHistory: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface FollowRelation {
  id: string;
  followerId: string;
  followingId: string;
  status: FollowStatus;
  createdAt: Date;
  updatedAt: Date;
  profile?: UserProfile;
}

export type FriendActivityType = "rating" | "note" | "watch";

export interface FriendActivityItem {
  id: string;
  type: FriendActivityType;
  actor: UserProfile;
  videoId: string;
  videoTitle: string;
  videoAuthor: string;
  videoThumbnail: string;
  createdAt: Date;
  ratingScore?: number;
  noteContent?: string;
  videoTimestampSec?: number | null;
}

export interface VideoMetadata {
  videoId: string;
  title: string;
  authorName: string;
  thumbnailUrl: string;
  cachedAt: Date;
}

export interface WatchLog {
  id: string;
  userId: string;
  videoId: string;
  watchedAt: Date;
  isSharedWithFollowers: boolean;
}

export interface RatingHistoryEntry {
  score: number;
  updatedAt: Date;
}

export interface UserRating {
  id: string;
  userId: string;
  videoId: string;
  score: number; // 0 to 10
  updatedAt: Date;
  ratingHistory?: RatingHistoryEntry[];
}

export interface VideoNote {
  id: string;
  userId: string;
  videoId: string;
  content: string;
  visibility: NoteVisibility;
  videoTimestampSec: number | null;
  ratingSnapshot?: number | null;
  createdAt: Date;
}

export interface Category {
  slug: string;
  label: string;
  description: string;
  isCurated: boolean;
  createdBy?: string;
  createdAt?: Date;
}

export interface UserVideoTag {
  id: string;
  uid: string;
  videoId: string;
  categorySlug: string;
  categoryLabel: string;
  scope: TagScope;
  shortNote: string;
  createdAt: Date;
  authorHandle?: string;
}

export interface VideoTag {
  id: string;
  videoId: string;
  categorySlug: string;
  categoryLabel: string;
  upvotes: number;
  downvotes: number;
  netScore: number;
  tagCount: number;
  updatedAt: Date;
}

export interface TagVote {
  id: string;
  videoId: string;
  categorySlug: string;
  uid: string;
  vote: TagVoteValue;
  updatedAt: Date;
}

export interface VaultVideoEntry {
  videoId: string;
  title: string;
  authorName: string;
  thumbnailUrl: string;
  rating: number | null;
  ratingHistory: RatingHistoryEntry[];
  notes: VideoNote[];
  watchLogs: WatchLog[];
  watchCount: number;
  firstWatchedAt: Date | null;
  lastWatchedAt: Date | null;
  tags: UserVideoTag[];
  hasEvolved: boolean;
}
