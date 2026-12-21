import type { FeatureKey, SeasonalEdition } from "@/types/domain";

export type FriendshipAwardCategory = "funny" | "friendship" | "special";

export interface PredefinedAwardMeta {
  key: string;
  category: FriendshipAwardCategory;
  title: string;
  description: string;
}

export const AWARD_CATEGORIES: ReadonlyArray<{
  key: FriendshipAwardCategory;
  label: string;
  subtitle: string;
}> = [
  {
    key: "funny",
    label: "Funny Awards",
    subtitle: "Laughs, inside jokes, and iconic quirks",
  },
  {
    key: "friendship",
    label: "Friendship Awards",
    subtitle: "Loyalty, warmth, and everyday care",
  },
  {
    key: "special",
    label: "Special Awards",
    subtitle: "Unforgettable bonds and standout moments",
  },
] as const;

export const PREDEFINED_FRIENDSHIP_AWARDS: readonly PredefinedAwardMeta[] = [
  // Funny Awards (1–7)
  {
    key: "drama_queen_king",
    category: "funny",
    title: "Drama Queen/King Award",
    description: "For the most dramatic friend.",
  },
  {
    key: "human_google",
    category: "funny",
    title: "Human Google Award",
    description: "Knows everything.",
  },
  {
    key: "late_latif",
    category: "funny",
    title: "Late Latif Award",
    description: "Always arrives late.",
  },
  {
    key: "walking_meme",
    category: "funny",
    title: "Walking Meme Award",
    description: "Makes everyone laugh.",
  },
  {
    key: "overthinking_champion",
    category: "funny",
    title: "Overthinking Champion",
    description: "Thinks about everything.",
  },
  {
    key: "biggest_foodie",
    category: "funny",
    title: "Biggest Foodie Award",
    description: "Always thinking about food.",
  },
  {
    key: "professional_teaser",
    category: "funny",
    title: "Professional Teaser Award",
    description: "Never misses a chance to tease.",
  },
  // Friendship Awards (8–14)
  {
    key: "forever_support",
    category: "friendship",
    title: "Forever Support Award",
    description: "Always there when needed.",
  },
  {
    key: "human_diary",
    category: "friendship",
    title: "Human Diary Award",
    description: "Knows all your secrets.",
  },
  {
    key: "ride_or_die",
    category: "friendship",
    title: "Ride or Die Award",
    description: "Stays through every situation.",
  },
  {
    key: "comfort_person",
    category: "friendship",
    title: "Comfort Person Award",
    description: "Makes everything feel better.",
  },
  {
    key: "unbreakable_bond",
    category: "friendship",
    title: "Unbreakable Bond Award",
    description: "A friendship that never fades.",
  },
  {
    key: "best_listener",
    category: "friendship",
    title: "Best Listener Award",
    description: "Listens without judging.",
  },
  {
    key: "purest_heart",
    category: "friendship",
    title: "Purest Heart Award",
    description: "Has the kindest heart.",
  },
  // Special Awards (15–20)
  {
    key: "memory_maker",
    category: "special",
    title: "Memory Maker Award",
    description: "Creates unforgettable memories.",
  },
  {
    key: "partner_in_crime",
    category: "special",
    title: "Partner in Crime Award",
    description: "The perfect troublemaking partner.",
  },
  {
    key: "unexpected_blessing",
    category: "special",
    title: "Unexpected Blessing Award",
    description: "Someone you are lucky to have met.",
  },
  {
    key: "golden_heart",
    category: "special",
    title: "Golden Heart Award",
    description: "Always cares for others.",
  },
  {
    key: "one_call_away",
    category: "special",
    title: "One Call Away Award",
    description: "Always available when needed.",
  },
  {
    key: "friendship_legend",
    category: "special",
    title: "Friendship Legend Award",
    description: "One of a kind.",
  },
] as const;

export const SECRET_SANTA_FESTIVE_QUOTE =
  "Some gifts are wrapped in paper, but the best ones are wrapped in mystery, kindness, and a little Christmas magic.";

export function findPredefinedAward(
  key: string
): PredefinedAwardMeta | undefined {
  return PREDEFINED_FRIENDSHIP_AWARDS.find((award) => award.key === key);
}

export type ChristmasFeatureSlug = Extract<
  FeatureKey,
  | "unsaid_chapter"
  | "friendship_tree"
  | "secret_santa"
  | "friendship_awards"
  | "christmas_unboxing"
>;

export type EditionCheck = SeasonalEdition;
