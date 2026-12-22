import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ONBOARDING_STEPS,
  ONBOARDING_STORAGE_KEY,
  computeCardPosition,
  isAutoOpenPath,
  readOnboardingStatus,
  shouldAutoOpenOnboarding,
  writeOnboardingStatus,
  type OnboardingStorageLike,
} from "../src/lib/onboarding";

function createMemoryStorage(): OnboardingStorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem(key) {
      return data.has(key) ? (data.get(key) ?? null) : null;
    },
    setItem(key, value) {
      data.set(key, value);
    },
  };
}

describe("First-visit onboarding tutorial", () => {
  it("defines all 7 required steps with expected welcome and finish copy", () => {
    assert.equal(ONBOARDING_STEPS.length, 7);
    assert.equal(ONBOARDING_STEPS[0].title, "Welcome to GridSpark ❤️");
    assert.match(
      ONBOARDING_STEPS[0].body,
      /celebrate friendship, create memories, share surprises/i
    );
    assert.equal(ONBOARDING_STEPS[1].badge, "Discover GridSpark");
    assert.equal(ONBOARDING_STEPS[2].title, "Create your first workspace.");
    assert.match(ONBOARDING_STEPS[3].body, /Explore GridSpark/i);
    assert.equal(ONBOARDING_STEPS[4].title, "Invite your friends.");
    assert.equal(ONBOARDING_STEPS[5].title, "Save your favourite memories.");
    assert.equal(ONBOARDING_STEPS[6].title, "Enjoy your GridSpark experience.");
    assert.equal(ONBOARDING_STEPS[6].body, "Your special moments are waiting.");
    for (const step of ONBOARDING_STEPS) {
      assert.equal(/dear\s*2027|explore\s*2027/i.test(`${step.badge} ${step.title} ${step.body}`), false);
    }

    const featuresText = (ONBOARDING_STEPS[3].highlights ?? []).join(" ");
    for (const feature of [
      "The Unsaid Chapter",
      "Our Virtual Christmas Tree",
      "Friendship Awards",
      "Christmas Unboxing",
      "Bestie Check",
      "2027 Prediction Bingo",
      "2027 Resolution",
      "Midnight Premiere",
    ]) {
      assert.ok(featuresText.includes(feature), `Missing feature in Step 4: ${feature}`);
    }
  });

  it("auto-opens strictly once on eligible first visits and respects completed/skipped state", () => {
    const store = createMemoryStorage();
    assert.equal(shouldAutoOpenOnboarding("/", store), true);
    assert.equal(shouldAutoOpenOnboarding("/christmas", store), true);
    assert.equal(shouldAutoOpenOnboarding("/new-year", store), true);

    // Never interrupts shared links, invites, auth flows, or private dashboards
    assert.equal(isAutoOpenPath("/p/abc123"), false);
    assert.equal(isAutoOpenPath("/invite/xyz"), false);
    assert.equal(isAutoOpenPath("/auth/login"), false);
    assert.equal(isAutoOpenPath("/auth/callback"), false);
    assert.equal(shouldAutoOpenOnboarding("/p/abc123", store), false);

    assert.equal(writeOnboardingStatus("completed", store), true);
    assert.equal(readOnboardingStatus(store), "completed");
    assert.equal(shouldAutoOpenOnboarding("/", store), false);

    const store2 = createMemoryStorage();
    assert.equal(writeOnboardingStatus("skipped", store2), true);
    assert.equal(readOnboardingStatus(store2), "skipped");
    assert.equal(shouldAutoOpenOnboarding("/", store2), false);

    // Legacy raw string compatibility
    const store3 = createMemoryStorage();
    store3.setItem(ONBOARDING_STORAGE_KEY, "completed");
    assert.equal(readOnboardingStatus(store3), "completed");
  });

  it("handles failing or unavailable storage safely without crashing", () => {
    const throwingStorage: OnboardingStorageLike = {
      getItem() {
        throw new Error("SecurityError");
      },
      setItem() {
        throw new Error("QuotaExceededError");
      },
    };
    assert.equal(readOnboardingStatus(throwingStorage), null);
    assert.equal(writeOnboardingStatus("completed", throwingStorage), false);
    assert.equal(shouldAutoOpenOnboarding("/", throwingStorage), true);
  });

  it("keeps the floating tutorial card inside desktop and mobile viewports", () => {
    const desktopPos = computeCardPosition(
      { top: 10, left: 420, width: 220, height: 48, right: 640, bottom: 58 },
      { width: 1440, height: 900 },
      { width: 460, height: 340 }
    );
    assert.equal(desktopPos.centered, false);
    assert.ok(desktopPos.top >= 58);
    assert.ok(desktopPos.left >= 16 && desktopPos.left + 460 <= 1440 - 16);

    const mobilePos = computeCardPosition(
      { top: 10, left: 10, width: 120, height: 40, right: 130, bottom: 50 },
      { width: 390, height: 844 },
      { width: 358, height: 340 }
    );
    assert.equal(mobilePos.centered, true);
    assert.ok(mobilePos.left >= 16 && mobilePos.top >= 16);
  });
});
