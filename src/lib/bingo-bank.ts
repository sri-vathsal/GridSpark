import type {
  BingoPredictionCategory,
  PredictionBingoTile,
} from "@/types/database";

export const BINGO_PREDICTION_CATEGORIES: readonly BingoPredictionCategory[] = [
  "PERSONAL LIFE",
  "FRIENDSHIP & RELATIONSHIPS",
  "FUN & ADVENTURE",
  "LIFESTYLE",
  "UNEXPECTED MOMENTS",
  "ACHIEVEMENTS",
] as const;

export const BINGO_EMOJI_CHOICES = [
  "✨",
  "🎯",
  "✈️",
  "🫶",
  "🎉",
  "🎨",
  "💪",
  "🎧",
  "🍕",
  "🍀",
  "🎁",
  "📸",
  "🌟",
  "🔥",
  "🦋",
  "🏆",
  "☕",
  "📚",
  "💫",
  "😂",
] as const;

export interface BingoPredictionBankItem {
  id: string;
  category: BingoPredictionCategory;
  emoji: string;
  label: string;
}

export const BINGO_PREDICTION_LIBRARY: readonly BingoPredictionBankItem[] = [
  // PERSONAL LIFE (9 items)
  { id: "pl-1", category: "PERSONAL LIFE", emoji: "🎨", label: "I'll discover a new hobby." },
  { id: "pl-2", category: "PERSONAL LIFE", emoji: "🌟", label: "I'll achieve something I've wanted for a long time." },
  { id: "pl-3", category: "PERSONAL LIFE", emoji: "🦋", label: "I'll become more confident." },
  { id: "pl-4", category: "PERSONAL LIFE", emoji: "📸", label: "I'll make an unforgettable memory." },
  { id: "pl-5", category: "PERSONAL LIFE", emoji: "🦁", label: "I'll finally overcome a fear." },
  { id: "pl-6", category: "PERSONAL LIFE", emoji: "🚀", label: "I'll try something outside my comfort zone." },
  { id: "pl-7", category: "PERSONAL LIFE", emoji: "🪴", label: "I'll build a habit I actually stick to." },
  { id: "pl-8", category: "PERSONAL LIFE", emoji: "🌅", label: "I'll watch an unforgettable sunrise." },
  { id: "pl-9", category: "PERSONAL LIFE", emoji: "📓", label: "I'll fill an entire journal with 2027 stories." },

  // FRIENDSHIP & RELATIONSHIPS (9 items)
  { id: "fr-1", category: "FRIENDSHIP & RELATIONSHIPS", emoji: "🫶", label: "I'll make a new close friend." },
  { id: "fr-2", category: "FRIENDSHIP & RELATIONSHIPS", emoji: "💌", label: "I'll reconnect with someone." },
  { id: "fr-3", category: "FRIENDSHIP & RELATIONSHIPS", emoji: "✨", label: "I'll meet someone who changes my life." },
  { id: "fr-4", category: "FRIENDSHIP & RELATIONSHIPS", emoji: "🥳", label: "I'll have an unforgettable moment with my favourite people." },
  { id: "fr-5", category: "FRIENDSHIP & RELATIONSHIPS", emoji: "🫂", label: "I'll make a friendship memory I'll never forget." },
  { id: "fr-6", category: "FRIENDSHIP & RELATIONSHIPS", emoji: "💫", label: "Someone unexpected will become important to me." },
  { id: "fr-7", category: "FRIENDSHIP & RELATIONSHIPS", emoji: "🎂", label: "I'll plan the best surprise for a friend." },
  { id: "fr-8", category: "FRIENDSHIP & RELATIONSHIPS", emoji: "📞", label: "I'll stay on a 3-hour late-night call with my bestie." },
  { id: "fr-9", category: "FRIENDSHIP & RELATIONSHIPS", emoji: "🎲", label: "I'll host an iconic game night." },

  // FUN & ADVENTURE (9 items)
  { id: "fa-1", category: "FUN & ADVENTURE", emoji: "✈️", label: "I'll travel somewhere new." },
  { id: "fa-2", category: "FUN & ADVENTURE", emoji: "🎉", label: "I'll attend an exciting event." },
  { id: "fa-3", category: "FUN & ADVENTURE", emoji: "🧭", label: "I'll try something I've never done before." },
  { id: "fa-4", category: "FUN & ADVENTURE", emoji: "🗺️", label: "I'll have a completely unexpected adventure." },
  { id: "fa-5", category: "FUN & ADVENTURE", emoji: "🚗", label: "I'll go on a spontaneous outing." },
  { id: "fa-6", category: "FUN & ADVENTURE", emoji: "📍", label: "I'll discover a new favourite place." },
  { id: "fa-7", category: "FUN & ADVENTURE", emoji: "🎤", label: "I'll sing my heart out at a concert or karaoke." },
  { id: "fa-8", category: "FUN & ADVENTURE", emoji: "🌊", label: "I'll take a dreamy weekend getaway." },
  { id: "fa-9", category: "FUN & ADVENTURE", emoji: "🎡", label: "I'll say yes to a random last-minute plan." },

  // LIFESTYLE (9 items)
  { id: "ls-1", category: "LIFESTYLE", emoji: "💇", label: "I'll change my hairstyle or appearance." },
  { id: "ls-2", category: "LIFESTYLE", emoji: "🛍️", label: "I'll buy something I've wanted for ages." },
  { id: "ls-3", category: "LIFESTYLE", emoji: "🎧", label: "I'll discover a new favourite song." },
  { id: "ls-4", category: "LIFESTYLE", emoji: "📺", label: "I'll become obsessed with a new series." },
  { id: "ls-5", category: "LIFESTYLE", emoji: "⏰", label: "I'll change my daily routine." },
  { id: "ls-6", category: "LIFESTYLE", emoji: "🍜", label: "I'll find a new favourite food." },
  { id: "ls-7", category: "LIFESTYLE", emoji: "☕", label: "I'll find my new favourite café order." },
  { id: "ls-8", category: "LIFESTYLE", emoji: "🧘", label: "I'll actually protect my sleep schedule." },
  { id: "ls-9", category: "LIFESTYLE", emoji: "🛋️", label: "I'll give my room a full cozy glow-up." },

  // UNEXPECTED MOMENTS (9 items)
  { id: "um-1", category: "UNEXPECTED MOMENTS", emoji: "🎁", label: "I'll receive a surprise." },
  { id: "um-2", category: "UNEXPECTED MOMENTS", emoji: "🍀", label: "I'll have a lucky day." },
  { id: "um-3", category: "UNEXPECTED MOMENTS", emoji: "⚡", label: "Something unexpected will happen." },
  { id: "um-4", category: "UNEXPECTED MOMENTS", emoji: "🔀", label: "I'll make a decision that changes my plans." },
  { id: "um-5", category: "UNEXPECTED MOMENTS", emoji: "🌌", label: "I'll experience a moment that feels unreal." },
  { id: "um-6", category: "UNEXPECTED MOMENTS", emoji: "😂", label: "I'll laugh until I can't breathe." },
  { id: "um-7", category: "UNEXPECTED MOMENTS", emoji: "🌈", label: "A random Tuesday will turn into my best day." },
  { id: "um-8", category: "UNEXPECTED MOMENTS", emoji: "📸", label: "I'll capture an accidental iconic photo." },
  { id: "um-9", category: "UNEXPECTED MOMENTS", emoji: "✨", label: "A wish I forgot about will quietly come true." },

  // ACHIEVEMENTS (9 items)
  { id: "ac-1", category: "ACHIEVEMENTS", emoji: "🎯", label: "I'll complete a personal goal." },
  { id: "ac-2", category: "ACHIEVEMENTS", emoji: "🛠️", label: "I'll learn a useful new skill." },
  { id: "ac-3", category: "ACHIEVEMENTS", emoji: "💰", label: "I'll save money for something special." },
  { id: "ac-4", category: "ACHIEVEMENTS", emoji: "🏆", label: "I'll accomplish something I'm proud of." },
  { id: "ac-5", category: "ACHIEVEMENTS", emoji: "✅", label: "I'll finish something I've been postponing." },
  { id: "ac-6", category: "ACHIEVEMENTS", emoji: "🔥", label: "I'll surprise myself with an achievement." },
  { id: "ac-7", category: "ACHIEVEMENTS", emoji: "📚", label: "I'll finish 5+ books or courses this year." },
  { id: "ac-8", category: "ACHIEVEMENTS", emoji: "🏅", label: "I'll hit a major creative or fitness milestone." },
  { id: "ac-9", category: "ACHIEVEMENTS", emoji: "💎", label: "I'll turn an ambitious 2027 idea into reality." },
] as const;

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates 16 unique Prediction Bingo tiles with a balanced mix across all 6 categories.
 * Avoids identical tiles with existingLabels when regenerating to maximize variety.
 */
export function generateBalancedBingoBoard(options?: {
  preserveCompletedIndices?: Set<number>;
  previousLabels?: string[];
}): PredictionBingoTile[] {
  const preserveCompleted = options?.preserveCompletedIndices ?? new Set<number>();
  const previousSet = new Set(
    (options?.previousLabels ?? []).map((l) => l.trim().toLowerCase())
  );

  // Build balanced category quotas: 4 categories get 3 items, 2 categories get 2 items (= 16 total)
  const shuffledCats = shuffle(BINGO_PREDICTION_CATEGORIES);
  const picked: BingoPredictionBankItem[] = [];
  const usedLabels = new Set<string>();

  shuffledCats.forEach((cat, idx) => {
    const quota = idx < 4 ? 3 : 2;
    const allInCat = BINGO_PREDICTION_LIBRARY.filter((item) => item.category === cat);
    const freshInCat = shuffle(
      allInCat.filter((item) => !previousSet.has(item.label.trim().toLowerCase()))
    );
    const restInCat = shuffle(
      allInCat.filter((item) => previousSet.has(item.label.trim().toLowerCase()))
    );
    const ordered = [...freshInCat, ...restInCat];

    let taken = 0;
    for (const candidate of ordered) {
      if (taken >= quota) break;
      const key = candidate.label.trim().toLowerCase();
      if (!usedLabels.has(key)) {
        usedLabels.add(key);
        picked.push(candidate);
        taken++;
      }
    }
  });

  // Safety top-up to ensure exact 16 unique items
  if (picked.length < 16) {
    for (const candidate of shuffle(BINGO_PREDICTION_LIBRARY)) {
      if (picked.length >= 16) break;
      const key = candidate.label.trim().toLowerCase();
      if (!usedLabels.has(key)) {
        usedLabels.add(key);
        picked.push(candidate);
      }
    }
  }

  return shuffle(picked)
    .slice(0, 16)
    .map((item, index) => ({
      index,
      label: item.label,
      emoji: item.emoji,
      category: item.category,
      is_completed_by_owner: preserveCompleted.has(index),
    }));
}

export function replaceSingleBingoTile(
  currentTiles: PredictionBingoTile[],
  targetIndex: number
): PredictionBingoTile | null {
  const existingLabels = new Set(
    currentTiles.map((t) => t.label.trim().toLowerCase())
  );
  const currentTile = currentTiles.find((t) => t.index === targetIndex);
  if (!currentTile) return null;

  const sameCatCandidates = shuffle(
    BINGO_PREDICTION_LIBRARY.filter(
      (item) =>
        item.category === currentTile.category &&
        !existingLabels.has(item.label.trim().toLowerCase())
    )
  );
  const anyCandidates = shuffle(
    BINGO_PREDICTION_LIBRARY.filter(
      (item) => !existingLabels.has(item.label.trim().toLowerCase())
    )
  );

  const next = sameCatCandidates[0] ?? anyCandidates[0];
  if (!next) return null;

  return {
    index: targetIndex,
    label: next.label,
    emoji: next.emoji,
    category: next.category,
    is_completed_by_owner: currentTile.is_completed_by_owner,
  };
}

export const BINGO_WIN_LINES: ReadonlyArray<{
  name: string;
  indices: readonly [number, number, number, number];
}> = [
  // Rows
  { name: "Row 1", indices: [0, 1, 2, 3] },
  { name: "Row 2", indices: [4, 5, 6, 7] },
  { name: "Row 3", indices: [8, 9, 10, 11] },
  { name: "Row 4", indices: [12, 13, 14, 15] },
  // Columns
  { name: "Column 1", indices: [0, 4, 8, 12] },
  { name: "Column 2", indices: [1, 5, 9, 13] },
  { name: "Column 3", indices: [2, 6, 10, 14] },
  { name: "Column 4", indices: [3, 7, 11, 15] },
  // Diagonals
  { name: "Main Diagonal", indices: [0, 5, 10, 15] },
  { name: "Anti-Diagonal", indices: [3, 6, 9, 12] },
] as const;

export function detectCompletedBingoLines(completedIndices: Set<number>): {
  completedLines: string[];
  highlightedTileIndices: Set<number>;
  completedCount: number;
  isFullBoard: boolean;
} {
  const completedLines: string[] = [];
  const highlightedTileIndices = new Set<number>();

  for (const line of BINGO_WIN_LINES) {
    if (line.indices.every((idx) => completedIndices.has(idx))) {
      completedLines.push(line.name);
      for (const idx of line.indices) {
        highlightedTileIndices.add(idx);
      }
    }
  }

  let completedCount = 0;
  for (let i = 0; i < 16; i++) {
    if (completedIndices.has(i)) completedCount++;
  }

  return {
    completedLines,
    highlightedTileIndices,
    completedCount,
    isFullBoard: completedCount === 16,
  };
}
