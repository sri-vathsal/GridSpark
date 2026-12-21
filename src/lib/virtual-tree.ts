import type {
  VirtualTreeDecorationColor,
  VirtualTreeDecorationShape,
  VirtualTreeDecorationType,
  VirtualTreeTheme,
} from "@/types/database";

export const DEFAULT_STAR_GREETING =
  "Merry Christmas & Happy New Year 2027! Wishing our friendship endless warmth and magic.";

export const VIRTUAL_TREE_THEMES: ReadonlyArray<{
  key: VirtualTreeTheme;
  label: string;
  subtitle: string;
  backdropClass: string;
  stageFrom: string;
  stageVia: string;
  stageTo: string;
  panelFrom: string;
  panelTo: string;
  borderHex: string;
  accentHex: string;
  glowRgba: string;
  trunkHex: string;
  giftLeftHex: string;
  giftRightHex: string;
  treePrimary: string;
  treeSecondary: string;
  treeDeep: string;
  garlandColor: string;
  starColor: string;
  lightColors: readonly string[];
  accentBadge: string;
}> = [
  {
    key: "classic_christmas",
    label: "Classic Christmas",
    subtitle: "Emerald pine, midnight navy & warm gold",
    backdropClass:
      "from-[#0a1c38] via-[#0b2e35] to-[#08162c] border-[#bae6fd]/45",
    stageFrom: "#0a1c38",
    stageVia: "#0b2e35",
    stageTo: "#08162c",
    panelFrom: "rgba(13, 66, 45, 0.92)",
    panelTo: "rgba(6, 35, 23, 0.95)",
    borderHex: "rgba(235, 194, 122, 0.52)",
    accentHex: "#f5d594",
    glowRgba: "rgba(253, 224, 71, 0.24)",
    trunkHex: "#5c3419",
    giftLeftHex: "#b91c1c",
    giftRightHex: "#047857",
    treePrimary: "#125b3e",
    treeSecondary: "#0c422c",
    treeDeep: "#07281a",
    garlandColor: "#f5d594",
    starColor: "#fcd34d",
    lightColors: ["#fbbf24", "#7dd3fc", "#fde68a", "#34d399"],
    accentBadge: "border-amber-300/45 bg-amber-500/15 text-amber-100",
  },
  {
    key: "golden_christmas",
    label: "Golden Christmas",
    subtitle: "Champagne gold, amber glow & ivory",
    backdropClass:
      "from-[#2a1c08] via-[#12261c] to-[#301e06] border-[#fcd34d]/55",
    stageFrom: "#2a1c08",
    stageVia: "#12261c",
    stageTo: "#301e06",
    panelFrom: "rgba(64, 42, 10, 0.92)",
    panelTo: "rgba(32, 20, 6, 0.95)",
    borderHex: "rgba(252, 211, 77, 0.62)",
    accentHex: "#fde68a",
    glowRgba: "rgba(254, 240, 138, 0.28)",
    trunkHex: "#6b421f",
    giftLeftHex: "#b45309",
    giftRightHex: "#854d0e",
    treePrimary: "#145338",
    treeSecondary: "#0e3b27",
    treeDeep: "#072417",
    garlandColor: "#fde68a",
    starColor: "#fef08a",
    lightColors: ["#fef08a", "#f59e0b", "#fde68a", "#fffbeb"],
    accentBadge: "border-yellow-300/55 bg-yellow-400/20 text-yellow-100",
  },
  {
    key: "candy_cane",
    label: "Candy Cane",
    subtitle: "Frosted silver, icy glacier & champagne",
    backdropClass:
      "from-[#10213d] via-[#1b3358] to-[#0d1c36] border-sky-200/45",
    stageFrom: "#10213d",
    stageVia: "#1b3358",
    stageTo: "#0d1c36",
    panelFrom: "rgba(27, 51, 88, 0.92)",
    panelTo: "rgba(13, 28, 54, 0.95)",
    borderHex: "rgba(186, 230, 253, 0.56)",
    accentHex: "#bae6fd",
    glowRgba: "rgba(186, 230, 253, 0.26)",
    trunkHex: "#5f3b26",
    giftLeftHex: "#be123c",
    giftRightHex: "#0284c7",
    treePrimary: "#166544",
    treeSecondary: "#0f4730",
    treeDeep: "#082d1e",
    garlandColor: "#e0f2fe",
    starColor: "#fde68a",
    lightColors: ["#bae6fd", "#ffffff", "#f5d594", "#fde68a"],
    accentBadge: "border-sky-200/50 bg-sky-400/20 text-sky-100",
  },
  {
    key: "winter_wonderland",
    label: "Winter Wonderland",
    subtitle: "Frost spruce, glacier blue & pearl",
    backdropClass:
      "from-[#0c2038] via-[#0e2d35] to-[#132946] border-sky-200/45",
    stageFrom: "#0c2038",
    stageVia: "#0e2d35",
    stageTo: "#132946",
    panelFrom: "rgba(14, 45, 53, 0.92)",
    panelTo: "rgba(12, 32, 56, 0.95)",
    borderHex: "rgba(125, 211, 252, 0.58)",
    accentHex: "#7dd3fc",
    glowRgba: "rgba(125, 211, 252, 0.26)",
    trunkHex: "#4b5563",
    giftLeftHex: "#0369a1",
    giftRightHex: "#0f766e",
    treePrimary: "#134e4a",
    treeSecondary: "#0f3b3b",
    treeDeep: "#082528",
    garlandColor: "#bae6fd",
    starColor: "#e0f2fe",
    lightColors: ["#7dd3fc", "#f0f9ff", "#dce4ef", "#fde68a"],
    accentBadge: "border-sky-300/50 bg-sky-400/20 text-sky-100",
  },
  {
    key: "colorful_christmas",
    label: "Colorful Christmas",
    subtitle: "Joyful fairy bulbs across deep evergreen",
    backdropClass:
      "from-[#161c42] via-[#0b2b36] to-[#11244a] border-sky-300/45",
    stageFrom: "#161c42",
    stageVia: "#0b2b36",
    stageTo: "#11244a",
    panelFrom: "rgba(22, 28, 66, 0.92)",
    panelTo: "rgba(11, 43, 54, 0.95)",
    borderHex: "rgba(249, 168, 212, 0.54)",
    accentHex: "#f9a8d4",
    glowRgba: "rgba(249, 168, 212, 0.22)",
    trunkHex: "#5c3419",
    giftLeftHex: "#e11d48",
    giftRightHex: "#0284c7",
    treePrimary: "#15803d",
    treeSecondary: "#166534",
    treeDeep: "#0b3a1d",
    garlandColor: "#f9a8d4",
    starColor: "#fde047",
    lightColors: ["#f43f5e", "#fbbf24", "#38bdf8", "#f5d58a", "#34d399"],
    accentBadge: "border-[#f5d58a]/45 bg-[#f5d58a]/20 text-[#fff8e8]",
  },
] as const;

export const VIRTUAL_DECORATION_TYPES: ReadonlyArray<{
  value: VirtualTreeDecorationType;
  label: string;
  emoji: string;
}> = [
  { value: "ornament", label: "Ornament", emoji: "🔴" },
  { value: "bell", label: "Christmas Bell", emoji: "🔔" },
  { value: "star", label: "Wish Star", emoji: "⭐" },
  { value: "ribbon", label: "Festive Ribbon", emoji: "🎀" },
  { value: "gift_box", label: "Gift Box (Under Tree)", emoji: "🎁" },
] as const;

export const VIRTUAL_DECORATION_SHAPES: ReadonlyArray<{
  value: VirtualTreeDecorationShape;
  label: string;
}> = [
  { value: "bauble", label: "Classic Bauble" },
  { value: "heart", label: "Heart Ornament" },
  { value: "snowflake", label: "Snowflake" },
  { value: "star", label: "Star Charm" },
  { value: "bell", label: "Golden Bell" },
  { value: "ribbon", label: "Satin Bow" },
  { value: "gift", label: "Wrapped Gift" },
] as const;

export const VIRTUAL_DECORATION_COLORS: ReadonlyArray<{
  value: VirtualTreeDecorationColor;
  label: string;
  hex: string;
  ring: string;
}> = [
  { value: "crimson", label: "Ruby Red", hex: "#dc2626", ring: "#fca5a5" },
  { value: "gold", label: "Champagne Gold", hex: "#eab308", ring: "#fef08a" },
  { value: "emerald", label: "Pine Emerald", hex: "#10b981", ring: "#a7f3d0" },
  { value: "ivory", label: "Snow Cream", hex: "#f5ebe0", ring: "#ffffff" },
  { value: "candy", label: "Candy Rose", hex: "#f43f5e", ring: "#fecdd3" },
  { value: "ice_blue", label: "Frost Blue", hex: "#38bdf8", ring: "#bae6fd" },
  { value: "violet", label: "Plum Berry", hex: "#a855f7", ring: "#e9d5ff" },
  { value: "amber", label: "Honey Ember", hex: "#f97316", ring: "#fed7aa" },
] as const;

export function getThemeMeta(theme: VirtualTreeTheme) {
  return (
    VIRTUAL_TREE_THEMES.find((t) => t.key === theme) ?? VIRTUAL_TREE_THEMES[0]
  );
}

export function getDecorationColorMeta(color: VirtualTreeDecorationColor) {
  return (
    VIRTUAL_DECORATION_COLORS.find((c) => c.value === color) ??
    VIRTUAL_DECORATION_COLORS[0]
  );
}

/**
 * Picks clean initial coordinates inside the evergreen silhouette (or under the tree for gift_box).
 */
export function pickDefaultDecorationPosition(
  type: VirtualTreeDecorationType,
  existingCount: number
): { pos_x: number; pos_y: number } {
  if (type === "gift_box") {
    const giftSlots = [
      { pos_x: 24, pos_y: 88 },
      { pos_x: 74, pos_y: 88 },
      { pos_x: 35, pos_y: 90 },
      { pos_x: 64, pos_y: 90 },
      { pos_x: 16, pos_y: 87 },
      { pos_x: 82, pos_y: 87 },
    ];
    return giftSlots[existingCount % giftSlots.length];
  }

  const treeSlots = [
    { pos_x: 50, pos_y: 26 },
    { pos_x: 41, pos_y: 38 },
    { pos_x: 59, pos_y: 39 },
    { pos_x: 34, pos_y: 52 },
    { pos_x: 50, pos_y: 49 },
    { pos_x: 65, pos_y: 53 },
    { pos_x: 28, pos_y: 66 },
    { pos_x: 43, pos_y: 65 },
    { pos_x: 57, pos_y: 66 },
    { pos_x: 71, pos_y: 67 },
    { pos_x: 36, pos_y: 76 },
    { pos_x: 63, pos_y: 76 },
  ];
  return treeSlots[existingCount % treeSlots.length];
}
