import type {
  ChristmasSubTabKey,
  NewYearFeatureKey,
  SeasonalEdition,
} from "@/types/domain";

export interface SharedVisitorQuickAction {
  key: ChristmasSubTabKey | NewYearFeatureKey;
  label: string;
  isPrimary?: boolean;
}

export function buildAdaptedInstruction(
  edition: SeasonalEdition,
  ownerName: string,
  availableTabKeys: Array<ChristmasSubTabKey | NewYearFeatureKey>,
  options?: {
    sealedNotesCount?: number;
    giftsCount?: number;
    premiereLocked?: boolean;
  }
): string {
  const parts: string[] = [];

  if (edition === "christmas") {
    if (availableTabKeys.includes("unsaid_chapter")) {
      parts.push(
        options?.sealedNotesCount && options.sealedNotesCount > 0
          ? `open ${options.sealedNotesCount === 1 ? "their sealed note" : `${options.sealedNotesCount} sealed notes`}`
          : "read their personal notes"
      );
    }
    if (availableTabKeys.includes("christmas_unboxing")) {
      parts.push(
        options?.giftsCount && options.giftsCount > 0
          ? "unwrap your surprise"
          : "check Christmas Unboxing"
      );
    }
    if (availableTabKeys.includes("virtual_christmas_tree")) {
      parts.push("decorate the shared Christmas tree");
    }
    if (availableTabKeys.includes("friendship_awards")) {
      parts.push("explore Friendship Awards");
    }
  } else {
    if (availableTabKeys.includes("midnight_premiere")) {
      parts.push(
        options?.premiereLocked
          ? "check the Midnight Premiere countdown"
          : "explore Our Story memories"
      );
    }
    if (availableTabKeys.includes("bestie_check")) {
      parts.push("take the Bestie Check");
    }
    if (availableTabKeys.includes("prediction_bingo")) {
      parts.push("stamp 2027 Prediction Bingo");
    }
    if (availableTabKeys.includes("resolution_2027")) {
      parts.push("view shared 2027 Resolutions");
    }
  }

  const experiencePhrase =
    parts.length === 0
      ? "Explore their message and memories"
      : parts.length === 1
        ? `Explore their message and ${parts[0]}`
        : `Explore their message, ${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;

  return `${ownerName} created this special space just for you! ${experiencePhrase}, and don't forget to create your own space too.`;
}

export function getSharedQuickActions(
  edition: SeasonalEdition,
  availableTabKeys: Array<ChristmasSubTabKey | NewYearFeatureKey>,
  options?: {
    sealedNotesCount?: number;
    giftsCount?: number;
    premiereUnlockedWithMedia?: boolean;
  }
): SharedVisitorQuickAction[] {
  const actions: SharedVisitorQuickAction[] = [];

  if (edition === "christmas") {
    const preferSurpriseFirst =
      (options?.giftsCount ?? 0) > 0 && (options?.sealedNotesCount ?? 0) === 0;

    if (availableTabKeys.includes("unsaid_chapter")) {
      actions.push({
        key: "unsaid_chapter",
        label: "Read Their Message",
        isPrimary: !preferSurpriseFirst,
      });
    }
    if (availableTabKeys.includes("christmas_unboxing")) {
      actions.push({
        key: "christmas_unboxing",
        label: "Open Your Surprise",
        isPrimary: preferSurpriseFirst || actions.length === 0,
      });
    }
    if (availableTabKeys.includes("virtual_christmas_tree")) {
      actions.push({
        key: "virtual_christmas_tree",
        label: actions.length === 0 ? "Start Here" : "Decorate Tree",
        isPrimary: actions.length === 0,
      });
    }
    if (availableTabKeys.includes("friendship_awards")) {
      actions.push({
        key: "friendship_awards",
        label: "Friendship Awards",
        isPrimary: actions.length === 0,
      });
    }
  } else {
    if (
      availableTabKeys.includes("midnight_premiere") &&
      options?.premiereUnlockedWithMedia
    ) {
      actions.push({
        key: "midnight_premiere",
        label: "Explore Our Memories",
        isPrimary: true,
      });
    }
    if (availableTabKeys.includes("bestie_check")) {
      actions.push({
        key: "bestie_check",
        label: actions.length === 0 ? "Start Here" : "Bestie Check",
        isPrimary: actions.length === 0,
      });
    }
    if (availableTabKeys.includes("prediction_bingo")) {
      actions.push({
        key: "prediction_bingo",
        label: actions.length === 0 ? "Start Here" : "2027 Bingo",
        isPrimary: actions.length === 0,
      });
    }
    if (
      availableTabKeys.includes("midnight_premiere") &&
      !options?.premiereUnlockedWithMedia
    ) {
      actions.push({
        key: "midnight_premiere",
        label: actions.length === 0 ? "Open Your Surprise" : "Midnight Premiere",
        isPrimary: actions.length === 0,
      });
    }
    if (availableTabKeys.includes("resolution_2027")) {
      actions.push({
        key: "resolution_2027",
        label: actions.length === 0 ? "Start Here" : "2027 Resolutions",
        isPrimary: actions.length === 0,
      });
    }
  }

  return actions;
}
