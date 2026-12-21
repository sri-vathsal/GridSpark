export const ONBOARDING_STORAGE_KEY = "dear2027_onboarding_v1";
export const ONBOARDING_OPEN_EVENT = "dear2027:open-tutorial";
export const ONBOARDING_VERSION = 1;

export type OnboardingStatus = "completed" | "skipped";

export interface OnboardingStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface OnboardingStepDef {
  id:
    | "welcome"
    | "editions"
    | "workspace"
    | "features"
    | "friends"
    | "memories"
    | "finish";
  badge: string;
  title: string;
  body: string;
  highlights?: readonly string[];
  targetSelector?: string;
}

export const AUTO_OPEN_ALLOWED_PATHS: readonly string[] = [
  "/",
  "/christmas",
  "/new-year",
  "/how-it-works",
  "/premium",
];

export const ONBOARDING_STEPS: readonly OnboardingStepDef[] = [
  {
    id: "welcome",
    badge: "Welcome",
    title: "Welcome to Dear 2027 ❤️",
    body: "A little space to celebrate friendship, create memories, share surprises and make special moments unforgettable.",
  },
  {
    id: "editions",
    badge: "Explore Editions",
    title: "Two Seasonal Worlds, One Home",
    body: "Switch effortlessly between Christmas 2026 and New Year 2027 from the top navigation. Each edition has its own festive theme, atmosphere, and interactive experiences.",
    highlights: [
      "Christmas 2026 — warm burgundy, forest green & champagne gold",
      "New Year 2027 — midnight blue, violet & sparkling fireworks",
    ],
    targetSelector: '[data-tour="nav-editions"]',
  },
  {
    id: "workspace",
    badge: "Your Workspace",
    title: "Create Your Personal Workspace",
    body: "Sign in once with Google or email to create private Christmas 2026 and New Year 2027 workspaces under one account. Everything stays safely separated for every user.",
    highlights: [
      "Sign up or log in using the top-right account controls",
      "Create and manage separate spaces for yourself and each friend",
    ],
    targetSelector: '[data-tour="nav-auth"]',
  },
  {
    id: "features",
    badge: "Key Features",
    title: "What You Can Create & Share",
    body: "Explore every active experience across both editions—designed for real friendships, laughs, and keepsakes.",
    highlights: [
      "Christmas: The Unsaid Chapter, Our Virtual Christmas Tree, Friendship Awards & Christmas Unboxing",
      "New Year: Bestie Check, 2027 Prediction Bingo, 2027 Resolution & Midnight Premiere (Our Story)",
    ],
    targetSelector: "#christmas-features",
  },
  {
    id: "friends",
    badge: "Invite Friends",
    title: "Share One Link With Your Friends",
    body: "Open My Friends or copy your workspace link to invite close friends. Each friendship stays private, and friends can join supported activities like decorating the tree, awards, unboxing, quizzes, and bingo.",
    highlights: [
      "Copy your personal invite or workspace share link in one tap",
      "Separate private workspaces keep every friendship organized",
    ],
    targetSelector: '[data-tour="nav-friends"]',
  },
  {
    id: "memories",
    badge: "Save Memories",
    title: "Saved Automatically & Private by Default",
    body: "Supported activities—including Bestie Check quizzes, Prediction Bingo boards, Virtual Tree decorations, Friendship Awards, Unboxing gifts, and Midnight Premiere photos—save automatically so you can revisit them anytime.",
    highlights: [
      "Return to GridSpark anytime to pick up where you left off",
      "Private media and friend spaces stay protected per account",
    ],
    targetSelector: '[data-tour="nav-brand"]',
  },
  {
    id: "finish",
    badge: "All Set",
    title: "You're all set! ✨",
    body: "Your special moments are waiting.",
  },
] as const;

export function readOnboardingStatus(
  storage?: OnboardingStorageLike | null
): OnboardingStatus | null {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== "undefined"
        ? window.localStorage
        : null;
  if (!store) return null;

  try {
    const raw = store.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) return null;
    if (raw === "completed" || raw === "skipped") return raw;
    const parsed = JSON.parse(raw) as { status?: unknown };
    if (parsed?.status === "completed" || parsed?.status === "skipped") {
      return parsed.status;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeOnboardingStatus(
  status: OnboardingStatus,
  storage?: OnboardingStorageLike | null
): boolean {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== "undefined"
        ? window.localStorage
        : null;
  if (!store) return false;

  try {
    store.setItem(
      ONBOARDING_STORAGE_KEY,
      JSON.stringify({
        status,
        version: ONBOARDING_VERSION,
        updatedAt: new Date().toISOString(),
      })
    );
    return true;
  } catch {
    return false;
  }
}

export function isAutoOpenPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return AUTO_OPEN_ALLOWED_PATHS.includes(pathname);
}

export function shouldAutoOpenOnboarding(
  pathname: string | null | undefined,
  storage?: OnboardingStorageLike | null
): boolean {
  if (!isAutoOpenPath(pathname)) return false;
  return readOnboardingStatus(storage) === null;
}

export function dispatchOpenTutorial(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ONBOARDING_OPEN_EVENT));
  }
}

export interface RectLike {
  top: number;
  left: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

export function computeCardPosition(
  target: RectLike | null,
  viewport: { width: number; height: number },
  card: { width: number; height: number },
  margin = 16
): { top: number; left: number; centered: boolean } {
  const safeW = Math.min(card.width, Math.max(240, viewport.width - margin * 2));
  const safeH = Math.min(card.height, Math.max(180, viewport.height - margin * 2));

  const centerLeft = Math.max(margin, (viewport.width - safeW) / 2);
  const centerTop = Math.max(margin, (viewport.height - safeH) / 2);

  if (!target || viewport.width < 640) {
    return {
      top: Math.round(centerTop),
      left: Math.round(centerLeft),
      centered: true,
    };
  }

  const gap = 18;
  const preferredLeft = Math.min(
    Math.max(margin, target.left + target.width / 2 - safeW / 2),
    viewport.width - safeW - margin
  );

  const spaceBelow = viewport.height - target.bottom - margin;
  const spaceAbove = target.top - margin;

  if (spaceBelow >= safeH + gap) {
    return {
      top: Math.round(target.bottom + gap),
      left: Math.round(preferredLeft),
      centered: false,
    };
  }

  if (spaceAbove >= safeH + gap) {
    return {
      top: Math.round(target.top - safeH - gap),
      left: Math.round(preferredLeft),
      centered: false,
    };
  }

  return {
    top: Math.round(centerTop),
    left: Math.round(centerLeft),
    centered: true,
  };
}
