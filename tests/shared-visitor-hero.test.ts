import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildAdaptedInstruction,
  getSharedQuickActions,
} from "../src/lib/shared-visitor";

describe("SharedVisitorHero helpers", () => {
  it("adapts Christmas visitor instructions to enabled experiences only", () => {
    const msg = buildAdaptedInstruction(
      "christmas",
      "Priya",
      ["unsaid_chapter", "christmas_unboxing"],
      { sealedNotesCount: 2, giftsCount: 1 }
    );
    assert.match(msg, /Priya created this special space just for you!/);
    assert.match(msg, /open 2 sealed notes/);
    assert.match(msg, /unwrap your surprise/);
    assert.match(msg, /create your own space too/);
    assert.equal(msg.includes("decorate the shared Christmas tree"), false);
    assert.equal(msg.includes("Friendship Awards"), false);
  });

  it("adapts New Year visitor instructions to enabled experiences only", () => {
    const msg = buildAdaptedInstruction(
      "new-year",
      "Aarav",
      ["bestie_check", "prediction_bingo", "midnight_premiere"],
      { premiereLocked: false }
    );
    assert.match(msg, /Aarav created this special space just for you!/);
    assert.match(msg, /explore Our Story memories/);
    assert.match(msg, /take the Bestie Check/);
    assert.match(msg, /stamp 2027 Prediction Bingo/);
    assert.equal(msg.includes("2027 Resolutions"), false);
  });

  it("picks primary and secondary action labels cleanly for Christmas", () => {
    const actionsNotesFirst = getSharedQuickActions(
      "christmas",
      ["unsaid_chapter", "virtual_christmas_tree", "christmas_unboxing"],
      { sealedNotesCount: 1, giftsCount: 1 }
    );
    assert.equal(actionsNotesFirst[0].key, "unsaid_chapter");
    assert.equal(actionsNotesFirst[0].label, "Read Their Message");
    assert.equal(actionsNotesFirst[0].isPrimary, true);
    assert.equal(actionsNotesFirst[1].key, "christmas_unboxing");
    assert.equal(actionsNotesFirst[1].label, "Open Your Surprise");

    const actionsGiftFirst = getSharedQuickActions(
      "christmas",
      ["unsaid_chapter", "christmas_unboxing"],
      { sealedNotesCount: 0, giftsCount: 2 }
    );
    assert.equal(actionsGiftFirst[1].key, "christmas_unboxing");
    assert.equal(actionsGiftFirst[1].isPrimary, true);
  });

  it("picks primary action labels cleanly for New Year", () => {
    const actionsUnlocked = getSharedQuickActions(
      "new-year",
      ["bestie_check", "prediction_bingo", "midnight_premiere"],
      { premiereUnlockedWithMedia: true }
    );
    assert.equal(actionsUnlocked[0].key, "midnight_premiere");
    assert.equal(actionsUnlocked[0].label, "Explore Our Memories");
    assert.equal(actionsUnlocked[0].isPrimary, true);

    const actionsLocked = getSharedQuickActions(
      "new-year",
      ["bestie_check", "prediction_bingo", "midnight_premiere"],
      { premiereUnlockedWithMedia: false }
    );
    assert.equal(actionsLocked[0].key, "bestie_check");
    assert.equal(actionsLocked[0].label, "Start Here");
    assert.equal(actionsLocked[0].isPrimary, true);
  });
});
