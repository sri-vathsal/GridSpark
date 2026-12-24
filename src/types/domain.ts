import type {
  BestieQuizPublicQuestion,
  PredictionBingoTile,
  SpaceFeatureRow,
  UnboxingReplyRow,
  UnboxingLinkRow,
} from "@/types/database";

export type SeasonalEdition = "christmas" | "new-year";

export type ChristmasFeatureKey =
  | "unsaid_chapter"
  | "friendship_tree"
  | "secret_santa"
  | "friendship_awards"
  | "christmas_unboxing";

export type NewYearFeatureKey =
  | "bestie_check"
  | "wrapped_2026"
  | "prediction_bingo"
  | "resolution_2027"
  | "midnight_premiere";

export type ChristmasSubTabKey =
  | "unsaid_chapter"
  | "virtual_christmas_tree"
  | "friendship_awards"
  | "christmas_unboxing";

export type FeatureKey = ChristmasFeatureKey | NewYearFeatureKey;

export interface EditionFeatureMeta<
  K extends string = ChristmasSubTabKey | NewYearFeatureKey,
> {
  key: K;
  edition: SeasonalEdition;
  title: string;
  description: string;
  ctaLabel: string;
  href: string;
  requiresOwnerReveal?: boolean;
}

export interface Profile {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  studentTag: string | null;
  preferredEdition: SeasonalEdition;
  isPremium: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SafeOwnerSpace {
  id: string;
  owner_id: string;
  edition: SeasonalEdition;
  season_year: number;
  title: string | null;
  share_code: string;
  has_passcode: boolean;
  accepting_responses: boolean;
  unboxing_unlocked: boolean;
  unlock_at: string | null;
  premiere_timezone?: string;
  created_at: string;
  updated_at: string;
  features: SpaceFeatureRow[];
  role?: "owner" | "partner";
  partner_display_name?: string | null;
  partner_username?: string | null;
  owner_display_name?: string | null;
  owner_username?: string | null;
  invite_code?: string | null;
}

export interface UnboxingLinkWithReplies extends UnboxingLinkRow {
  replies: UnboxingReplyRow[];
}

export interface FriendParticipantProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
}

export interface FriendSummary {
  friendshipId: string;
  status: "pending" | "accepted";
  role: "owner" | "friend";
  friend: FriendParticipantProfile;
  editions: SeasonalEdition[];
  christmasSpaceId: string | null;
  newYearSpaceId: string | null;
  lastActivityAt: string;
  createdAt: string;
}

export interface FriendshipWorkspaceContext {
  friendshipId: string;
  status: "pending" | "accepted";
  role: "owner" | "friend";
  friend: FriendParticipantProfile;
  christmasSpace: SafeOwnerSpace | null;
  newYearSpace: SafeOwnerSpace | null;
  createdAt: string;
}

export interface PublicSpaceSnapshot {
  space: {
    id: string;
    owner_id: string;
    edition: SeasonalEdition;
    season_year: number;
    title: string | null;
    share_code: string;
    has_passcode: boolean;
    accepting_responses: boolean;
    unboxing_unlocked: boolean;
    unlock_at: string | null;
    premiere_timezone?: string;
    is_reveal_unlocked: boolean;
  };
  midnightPremiere?: {
    hasVideo: boolean;
    unlockAt: string | null;
    premiereTimezone: string;
    isUnlocked: boolean;
    serverNow: string;
    premiereTitle?: string | null;
    greetingMessage?: string | null;
    openingMessage?: string | null;
    photoCount?: number;
  } | null;
  owner: {
    display_name: string;
    username: string;
    student_tag: string | null;
  };
  features: Array<{
    feature_key: FeatureKey;
    is_enabled: boolean;
    custom_prompt: string | null;
  }>;
  bestieQuiz: {
    id: string;
    title: string;
    questions: BestieQuizPublicQuestion[];
    updated_at?: string;
  } | null;
  bestieAttempts?: Array<{
    id: string;
    guest_name: string;
    score: number;
    total_questions: number;
    created_at: string;
  }>;
  bingoBoard: {
    id: string;
    grid_size: 4;
    tiles: PredictionBingoTile[];
    updated_at?: string;
  } | null;
  bingoStamps?: Array<{
    id: string;
    guest_alias: string;
    selected_indices: number[];
    custom_prediction: string | null;
    created_at: string;
  }>;
  publicResolutions?: Array<{
    id: string;
    title: string;
    category: string;
    is_completed: boolean;
    sort_order: number;
    created_at: string;
  }>;
}
