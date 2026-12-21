import type {
  ChristmasSubTabKey,
  EditionFeatureMeta,
  NewYearFeatureKey,
  SeasonalEdition,
} from "@/types/domain";

export const SHARED_NAV_ITEMS = [
  { label: "Christmas", href: "/", edition: "christmas" as SeasonalEdition },
  { label: "New Year", href: "/new-year", edition: "new-year" as SeasonalEdition },
  { label: "My Friends", href: "/friends", edition: null },
  { label: "How it Works", href: "/how-it-works", edition: null },
  { label: "Premium", href: "/premium", edition: null },
] as const;

export const CHRISTMAS_FEATURES: readonly EditionFeatureMeta<ChristmasSubTabKey>[] = [
  {
    key: "unsaid_chapter",
    edition: "christmas",
    title: "The Unsaid Chapter",
    description: "Anonymous confessions, appreciation and memories.",
    ctaLabel: "Open Chapter",
    href: "/christmas#unsaid-chapter",
  },
  {
    key: "virtual_christmas_tree",
    edition: "christmas",
    title: "Our Virtual Christmas Tree",
    description: "Decorate a shared festive tree together with ornaments, lights and notes.",
    ctaLabel: "Decorate Tree",
    href: "/christmas#virtual-christmas-tree",
  },
  {
    key: "friendship_awards",
    edition: "christmas",
    title: "Friendship Awards",
    description: "Discover the fun titles your friends give you.",
    ctaLabel: "View Nominations",
    href: "/christmas#friendship-awards",
  },
  {
    key: "christmas_unboxing",
    edition: "christmas",
    title: "Christmas Unboxing",
    description: "Unlock your gifts, wishes and surprises on Christmas Day.",
    ctaLabel: "View Countdown",
    href: "/christmas#christmas-unboxing",
    requiresOwnerReveal: true,
  },
] as const;

export const CHRISTMAS_TOGGLEABLE_FEATURES: readonly EditionFeatureMeta<
  Exclude<ChristmasSubTabKey, "virtual_christmas_tree">
>[] = CHRISTMAS_FEATURES.filter(
  (
    f
  ): f is EditionFeatureMeta<
    Exclude<ChristmasSubTabKey, "virtual_christmas_tree">
  > => f.key !== "virtual_christmas_tree"
);

export const NEW_YEAR_FEATURES: readonly EditionFeatureMeta<NewYearFeatureKey>[] = [
  {
    key: "bestie_check",
    edition: "new-year",
    title: "Bestie Check",
    description: "Find out how well your friends really know you.",
    ctaLabel: "Take the Check",
    href: "/new-year#bestie-check",
  },
  {
    key: "prediction_bingo",
    edition: "new-year",
    title: "2027 Prediction Bingo",
    description: "What do your friends think your 2027 will look like?",
    ctaLabel: "Play Bingo",
    href: "/new-year#prediction-bingo",
  },
  {
    key: "resolution_2027",
    edition: "new-year",
    title: "2027 Resolution",
    description: "Set your goals, dreams and promises for 2027.",
    ctaLabel: "Set My Resolutions",
    href: "/new-year#resolution-2027",
  },
  {
    key: "midnight_premiere",
    edition: "new-year",
    title: "Midnight Premiere",
    description: "The grand reveal of your New Year journey.",
    ctaLabel: "Watch the Premiere",
    href: "/new-year#midnight-premiere",
    requiresOwnerReveal: true,
  },
] as const;
