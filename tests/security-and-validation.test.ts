import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  RECEIVED_WISH_CATEGORIES,
  receivedWishPatchSchema,
  receivedWishSubmitSchema,
} from "@/lib/received-wishes";
import {
  detectPremiereImageFormat,
  validatePremiereImageUpload,
} from "../src/lib/premiere-experience";
import {
  bestieAttemptSubmissionSchema,
  bestieQuizWriteSchema,
  bingoBoardWriteSchema,
  bingoStampSubmissionSchema,
  christmasEntrySubmissionSchema,
  containsBlockedContent,
  friendshipAwardCreateSchema,
  friendshipJoinSchema,
  friendshipTreeItemCreateSchema,
  friendshipTreeItemUpdateSchema,
  moderationGuestReportSchema,
  moderationOwnerReportSchema,
  profileUpdateSchema,
  shareCodeSchema,
  spaceCreateSchema,
  unboxingReplyCreateSchema,
  virtualTreeConfigUpdateSchema,
  virtualTreeDecorationCreateSchema,
  virtualTreeDecorationUpdateSchema,
  premiereUploadInitSchema,
  premiereVideoSaveSchema,
} from "../src/lib/safety/moderation";
import {
  VIRTUAL_TREE_THEMES,
  pickDefaultDecorationPosition,
} from "../src/lib/virtual-tree";
import {
  buildAuthCallbackUrl,
  formatGoogleOAuthStartError,
  getFriendlyAuthErrorMessage,
  normalizeOAuthCallbackError,
} from "../src/lib/auth-helpers";
import {
  MAX_PREMIERE_VIDEO_BYTES,
  formatFileSizeMB,
  formatVideoDuration,
  utcIsoToWallClock,
  validatePremiereFileCandidate,
  wallClockToUtcIso,
} from "../src/lib/premiere-video";
import {
  PREDEFINED_FRIENDSHIP_AWARDS,
  SECRET_SANTA_FESTIVE_QUOTE,
} from "../src/lib/awards";
import {
  CHRISTMAS_FEATURES,
  CHRISTMAS_TOGGLEABLE_FEATURES,
  NEW_YEAR_FEATURES,
} from "../src/lib/editions";
import { isAutomatedPreviewOrBot } from "../src/lib/crawler";
import {
  buildDashboardDestination,
  sanitizeInternalRedirect,
} from "../src/lib/http";
import { safeApiRequest } from "../src/lib/client-api";
import {
  BESTIE_GENZ_QUESTION_BANK,
  BESTIE_QUESTION_CATEGORIES,
  generateBestieQuestions,
  getBestieScoreReaction,
  replaceSingleBestieQuestion,
} from "../src/lib/bestie-bank";
import {
  BINGO_PREDICTION_CATEGORIES,
  BINGO_PREDICTION_LIBRARY,
  detectCompletedBingoLines,
  generateBalancedBingoBoard,
  replaceSingleBingoTile,
} from "../src/lib/bingo-bank";

describe("Safety moderation filter", () => {
  it("preserves legitimate vocabulary containing 'die'", () => {
    for (const phrase of [
      "We studied all night before finals",
      "Engineering studies and late night chai",
      "Favorite indie playlist of 2026",
      "Starting a healthier diet in 2027",
      "Borrowed my friend's oversized hoodie",
    ]) {
      assert.equal(containsBlockedContent(phrase), false, phrase);
    }
  });

  it("blocks genuine harm phrases and standalone toxic words", () => {
    for (const bad of [
      "kill yourself",
      "KYS",
      "self-harm tips",
      "go die now",
      "die",
    ]) {
      assert.equal(containsBlockedContent(bad), true, bad);
    }
  });
});

describe("Open-redirect prevention", () => {
  it("blocks protocol-relative, backslash, and external URLs", () => {
    assert.equal(sanitizeInternalRedirect("//evil.com"), "/dashboard");
    assert.equal(sanitizeInternalRedirect("/\\evil.com"), "/dashboard");
    assert.equal(sanitizeInternalRedirect("https://evil.com"), "/dashboard");
    assert.equal(
      sanitizeInternalRedirect("/dashboard?edition=christmas"),
      "/dashboard?edition=christmas"
    );
  });

  it("builds safe dashboard destinations only for valid editions/features", () => {
    assert.equal(
      buildDashboardDestination("christmas", "unsaid_chapter"),
      "/dashboard?edition=christmas&feature=unsaid_chapter"
    );
    assert.equal(
      buildDashboardDestination("christmas", "bestie_check"),
      "/dashboard?edition=christmas"
    );
    assert.equal(buildDashboardDestination("invalid", "x"), "/dashboard");
  });
});

describe("PostgreSQL constraint parity in Zod schemas", () => {
  it("rejects is_premium injection in profileUpdateSchema (strict)", () => {
    const parsed = profileUpdateSchema.safeParse({
      display_name: "Aarav",
      is_premium: true,
    });
    assert.equal(parsed.success, false);
  });

  it("enforces shareCode regex and spaceCreateSchema edition", () => {
    assert.equal(shareCodeSchema.safeParse("abc_123XYZ").success, true);
    assert.equal(shareCodeSchema.safeParse("short").success, false);
    assert.equal(
      spaceCreateSchema.safeParse({ edition: "christmas", season_year: 2027 })
        .success,
      true
    );
  });

  it("rejects christmas_unboxing as a guest christmas_entries submission", () => {
    const parsed = christmasEntrySubmissionSchema.safeParse({
      feature_key: "christmas_unboxing",
      sender_alias: "Bestie",
      message: "Happy holidays!",
    });
    assert.equal(parsed.success, false);
  });

  it("validates Bestie Check questions and 16 unique Bingo tiles", () => {
    assert.equal(
      bestieQuizWriteSchema.safeParse({
        title: "Know me?",
        questions: [
          {
            prompt: "Favorite snack?",
            options: ["Samosa", "Momos", "Pani Puri", "Dosa"],
            correctIndex: 1,
          },
        ],
      }).success,
      true
    );

    assert.equal(
      bestieAttemptSubmissionSchema.safeParse({
        guest_name: "Riya",
        answers: [0, 3],
      }).success,
      true
    );

    const validTiles = Array.from({ length: 16 }, (_, index) => ({
      index,
      label: `Prediction ${index + 1}`,
      is_completed_by_owner: false,
    }));
    assert.equal(
      bingoBoardWriteSchema.safeParse({ tiles: validTiles }).success,
      true
    );

    assert.equal(
      bingoStampSubmissionSchema.safeParse({
        guest_alias: "Kabir",
        selected_indices: [0, 0],
      }).success,
      false
    );
  });

  it("separates owner vs guest moderation target tables cleanly", () => {
    const validUuid = "11111111-1111-4111-8111-111111111111";
    assert.equal(
      moderationOwnerReportSchema.safeParse({
        target_table: "christmas_entries",
        target_id: validUuid,
        reason: "Spam message received",
      }).success,
      true
    );
    assert.equal(
      moderationOwnerReportSchema.safeParse({
        target_table: "user_spaces",
        target_id: validUuid,
        reason: "Owner cannot report user_spaces directly",
      }).success,
      false
    );
    assert.equal(
      moderationGuestReportSchema.safeParse({
        target_table: "user_spaces",
        target_id: validUuid,
        reason: "Abusive public prompt",
      }).success,
      true
    );
  });
});

describe("safeApiRequest client error resilience", () => {
  it("handles network TypeError (Failed to fetch) without throwing", async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    try {
      const res = await safeApiRequest("/api/spaces", { method: "POST" });
      assert.equal(res.ok, false);
      assert.equal(res.status, 0);
      assert.match(res.error ?? "", /Unable to reach the server/i);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it("handles HTTP 400, 401, 403, 404, 409, 429, 500 and invalid JSON safely", async () => {
    const origFetch = globalThis.fetch;
    try {
      for (const status of [400, 401, 403, 404, 409, 429, 500]) {
        globalThis.fetch = async () =>
          new Response("<html>bad gateway</html>", {
            status,
            headers: { "Content-Type": "text/html" },
          });
        const res = await safeApiRequest("/api/spaces");
        assert.equal(res.ok, false);
        assert.equal(res.status, status);
        assert.ok(res.error && res.error.length > 0);
        assert.doesNotMatch(res.error ?? "", /<html>/i);
      }

      globalThis.fetch = async () =>
        new Response("not-json", { status: 200 });
      const badJsonRes = await safeApiRequest("/api/spaces");
      assert.equal(badJsonRes.ok, false);
      assert.match(badJsonRes.error ?? "", /unexpected response/i);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

describe("Friendship Tree, Awards, Secret Santa, and Unboxing validation", () => {
  it("includes all 20 predefined Friendship Awards across 3 categories and the Secret Santa quote", () => {
    assert.equal(PREDEFINED_FRIENDSHIP_AWARDS.length, 20);
    assert.equal(
      PREDEFINED_FRIENDSHIP_AWARDS.filter((a) => a.category === "funny").length,
      7
    );
    assert.equal(
      PREDEFINED_FRIENDSHIP_AWARDS.filter((a) => a.category === "friendship").length,
      7
    );
    assert.equal(
      PREDEFINED_FRIENDSHIP_AWARDS.filter((a) => a.category === "special").length,
      6
    );
    assert.equal(
      SECRET_SANTA_FESTIVE_QUOTE,
      "Some gifts are wrapped in paper, but the best ones are wrapped in mystery, kindness, and a little Christmas magic."
    );
  });

  it("enforces HTTPS photo URLs and optimistic concurrency version on Friendship Tree items", () => {
    assert.equal(
      friendshipTreeItemCreateSchema.safeParse({
        item_type: "photo",
        title: "Winter Chai",
        content: "Our favorite winter memory together.",
        photo_url: "https://example.com/chai.jpg",
      }).success,
      true
    );
    assert.equal(
      friendshipTreeItemCreateSchema.safeParse({
        item_type: "photo",
        title: "Bad URL",
        content: "Should reject http URL",
        photo_url: "http://example.com/chai.jpg",
      }).success,
      false
    );
    assert.equal(
      friendshipTreeItemUpdateSchema.safeParse({
        title: "Missing version",
      }).success,
      false
    );
    assert.equal(
      friendshipTreeItemUpdateSchema.safeParse({
        version: 2,
        title: "Updated Memory",
      }).success,
      true
    );
  });

  it("validates custom Friendship Awards and friendship invite codes", () => {
    assert.equal(
      friendshipAwardCreateSchema.safeParse({
        award_key: null,
        category: "special",
        title: "Midnight Chai Saviour",
        description: "Always brings warm snacks during late-night projects.",
        personal_message: "Thank you for everything this year!",
        is_custom: true,
      }).success,
      true
    );
    assert.equal(
      friendshipAwardCreateSchema.safeParse({
        category: "funny",
        title: "go die",
        description: "Abusive custom award",
        is_custom: true,
      }).success,
      false
    );
    assert.equal(
      friendshipJoinSchema.safeParse({ invite_code: "AbcDef_12345" }).success,
      true
    );
  });

  it("identifies messaging-app previews and bots while allowing genuine browser visits", () => {
    for (const botHeaders of [
      new Headers({ "user-agent": "WhatsApp/2.23.20.0 A" }),
      new Headers({ "user-agent": "TelegramBot (like TwitterBot)" }),
      new Headers({ "user-agent": "facebookexternalhit/1.1" }),
      new Headers({ "user-agent": "Discordbot/2.0" }),
      new Headers({
        "user-agent": "Mozilla/5.0",
        "sec-purpose": "prefetch",
      }),
      new Headers({
        "user-agent": "Mozilla/5.0",
        "next-router-prefetch": "1",
      }),
    ]) {
      assert.equal(isAutomatedPreviewOrBot(botHeaders), true);
    }

    const humanHeaders = new Headers({
      "user-agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    });
    assert.equal(isAutomatedPreviewOrBot(humanHeaders), false);
  });

  it("validates Christmas Unboxing replies and applies safe default alias", () => {
    const parsed = unboxingReplyCreateSchema.safeParse({
      sender_alias: "",
      reply_message: "Thank you so much for this wonderful surprise!",
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.sender_alias, "Someone Special");
    }

    assert.equal(
      unboxingReplyCreateSchema.safeParse({
        reply_message: "x",
      }).success,
      false
    );
  });
});

describe("Bestie Check Gen Z automatic generation", () => {
  it("generates 5, 10, and 15 unique randomized questions with 4 options each", () => {
    assert.equal(BESTIE_QUESTION_CATEGORIES.length, 7);
    assert.ok(BESTIE_GENZ_QUESTION_BANK.length >= 100);

    for (const count of [5, 10, 15] as const) {
      const generated = generateBestieQuestions({
        count,
        categories: "surprise",
      });
      assert.equal(generated.length, count);
      const uniquePrompts = new Set(
        generated.map((q) => q.prompt.trim().toLowerCase())
      );
      assert.equal(uniquePrompts.size, count);
      for (const q of generated) {
        assert.equal(q.options.length, 4);
        assert.ok(q.options.every((opt) => opt.trim().length > 0));
        assert.ok(q.correctIndex >= 0 && q.correctIndex <= 3);
      }
    }

    const filtered = generateBestieQuestions({
      count: 5,
      categories: ["🍕 Food & Drinks", "😂 Funny & Crazy"],
    });
    assert.equal(filtered.length, 5);
  });

  it("replaces a single question without duplicating existing quiz prompts", () => {
    const initial = generateBestieQuestions({ count: 5, categories: "surprise" });
    const replacement = replaceSingleBestieQuestion(initial, 0, "surprise");
    assert.ok(replacement);
    const existingSet = new Set(
      initial.map((q) => q.prompt.trim().toLowerCase())
    );
    assert.equal(
      existingSet.has(replacement.prompt.trim().toLowerCase()),
      false
    );
  });

  it("returns friendly bestie score reactions across all score brackets", () => {
    assert.equal(
      getBestieScoreReaction(10, 10).reaction,
      "WOW! You know me way too well! Bestie forever! 💗"
    );
    assert.equal(
      getBestieScoreReaction(9, 10).reaction,
      "WOW! You know me way too well! Bestie forever! 💗"
    );
    assert.equal(
      getBestieScoreReaction(8, 10).reaction,
      "Nice one! You really know your bestie! 🔥"
    );
    assert.equal(
      getBestieScoreReaction(5, 10).reaction,
      "Not bad! Time to hang out more and catch up! 😂"
    );
    assert.equal(
      getBestieScoreReaction(2, 10).reaction,
      "Haha, do we even know each other?! 💀"
    );
  });

  it("rejects duplicate question prompts in bestieQuizWriteSchema", () => {
    const duplicateResult = bestieQuizWriteSchema.safeParse({
      title: "My Bestie Quiz",
      questions: [
        {
          prompt: "What's my biggest red flag?",
          options: ["A", "B", "C", "D"],
          correctIndex: 0,
        },
        {
          prompt: "what's my biggest red flag?",
          options: ["E", "F", "G", "H"],
          correctIndex: 1,
        },
      ],
    });
    assert.equal(duplicateResult.success, false);
  });
});

describe("2027 Prediction Bingo automatic generation & win detection", () => {
  it("generates 16 unique balanced predictions across all 6 categories with emojis", () => {
    assert.equal(BINGO_PREDICTION_CATEGORIES.length, 6);
    assert.ok(BINGO_PREDICTION_LIBRARY.length >= 48);

    const boardA = generateBalancedBingoBoard();
    const boardB = generateBalancedBingoBoard({
      previousLabels: boardA.map((t) => t.label),
    });

    assert.equal(boardA.length, 16);
    assert.equal(boardB.length, 16);

    const labelsA = new Set(boardA.map((t) => t.label.trim().toLowerCase()));
    const labelsB = new Set(boardB.map((t) => t.label.trim().toLowerCase()));
    assert.equal(labelsA.size, 16);
    assert.equal(labelsB.size, 16);

    // Balanced representation: every category must appear 2 or 3 times across 16 tiles
    const catCounts = new Map<string, number>();
    for (const tile of boardA) {
      assert.ok(tile.emoji && tile.emoji.length > 0);
      assert.ok(tile.category);
      catCounts.set(tile.category!, (catCounts.get(tile.category!) ?? 0) + 1);
    }
    assert.equal(catCounts.size, 6);
    for (const count of catCounts.values()) {
      assert.ok(count >= 2 && count <= 3);
    }

    // Regenerating with previousLabels differs from the previous board
    const overlapCount = boardB.filter((t) =>
      labelsA.has(t.label.trim().toLowerCase())
    ).length;
    assert.ok(overlapCount < 16);
  });

  it("preserves completed stamp indices on regeneration and replaces single tile cleanly", () => {
    const preserved = new Set([0, 5, 10]);
    const regenerated = generateBalancedBingoBoard({
      preserveCompletedIndices: preserved,
    });
    assert.equal(regenerated[0].is_completed_by_owner, true);
    assert.equal(regenerated[5].is_completed_by_owner, true);
    assert.equal(regenerated[10].is_completed_by_owner, true);
    assert.equal(regenerated[1].is_completed_by_owner, false);

    const replacement = replaceSingleBingoTile(regenerated, 1);
    assert.ok(replacement);
    assert.equal(replacement.index, 1);
    const existingSet = new Set(
      regenerated.map((t) => t.label.trim().toLowerCase())
    );
    assert.equal(
      existingSet.has(replacement.label.trim().toLowerCase()),
      false
    );
  });

  it("detects completed rows, columns, diagonals, and full 16-tile blackout", () => {
    const row1 = detectCompletedBingoLines(new Set([0, 1, 2, 3]));
    assert.deepEqual(row1.completedLines, ["Row 1"]);
    assert.equal(row1.isFullBoard, false);
    assert.equal(row1.completedCount, 4);

    const col2 = detectCompletedBingoLines(new Set([1, 5, 9, 13]));
    assert.deepEqual(col2.completedLines, ["Column 2"]);

    const diag = detectCompletedBingoLines(new Set([0, 5, 10, 15]));
    assert.deepEqual(diag.completedLines, ["Main Diagonal"]);

    const antiDiag = detectCompletedBingoLines(new Set([3, 6, 9, 12]));
    assert.deepEqual(antiDiag.completedLines, ["Anti-Diagonal"]);

    const fullBoard = detectCompletedBingoLines(
      new Set(Array.from({ length: 16 }, (_, idx) => idx))
    );
    assert.equal(fullBoard.isFullBoard, true);
    assert.equal(fullBoard.completedLines.length, 10);
    assert.equal(fullBoard.highlightedTileIndices.size, 16);
  });

  it("rejects duplicate tile predictions in bingoBoardWriteSchema", () => {
    const tiles = generateBalancedBingoBoard();
    const withDuplicate = tiles.map((t) =>
      t.index === 1 ? { ...t, label: tiles[0].label } : t
    );
    const parsed = bingoBoardWriteSchema.safeParse({ tiles: withDuplicate });
    assert.equal(parsed.success, false);
  });
});

describe("Virtual Christmas Tree themes, validation, and placement", () => {
  it("provides all 5 Christmas themes and valid default placement coordinates", () => {
    assert.equal(VIRTUAL_TREE_THEMES.length, 5);
    const giftPos = pickDefaultDecorationPosition("gift_box", 0);
    assert.ok(giftPos.pos_y >= 85);
    const starPos = pickDefaultDecorationPosition("ornament", 2);
    assert.ok(starPos.pos_x >= 10 && starPos.pos_x <= 90);
    assert.ok(starPos.pos_y >= 12 && starPos.pos_y <= 90);
  });

  it("validates virtual tree config updates and rejects invalid theme names", () => {
    const ok = virtualTreeConfigUpdateSchema.safeParse({
      version: 2,
      theme: "golden_christmas",
      lights_on: false,
      snowfall_on: true,
      star_greeting: "Warm wishes for 2027!",
    });
    assert.equal(ok.success, true);

    const bad = virtualTreeConfigUpdateSchema.safeParse({
      version: 1,
      theme: "neon_halloween",
    });
    assert.equal(bad.success, false);
  });

  it("enforces HTTPS photos, safe messages, bounds, and version on Virtual Tree decorations", () => {
    const valid = virtualTreeDecorationCreateSchema.safeParse({
      decoration_type: "bell",
      shape: "bell",
      color: "gold",
      message: "Golden memories all 2026!",
      author_initials: "A+B",
      photo_url: "https://example.com/tree.jpg",
      pos_x: 42.5,
      pos_y: 55.25,
    });
    assert.equal(valid.success, true);

    assert.equal(
      virtualTreeDecorationCreateSchema.safeParse({
        decoration_type: "ornament",
        shape: "bauble",
        color: "crimson",
        message: "Unsafe photo URL",
        photo_url: "http://insecure.example.com/pic.jpg",
        pos_x: 50,
        pos_y: 50,
      }).success,
      false
    );

    assert.equal(
      virtualTreeDecorationUpdateSchema.safeParse({
        pos_x: 45,
      }).success,
      false // missing required version
    );
  });
});

describe("Midnight Premiere MP4 validation and timezone boundary math", () => {
  it("accepts valid <= 50 MB MP4 files and rejects invalid formats or oversized uploads", () => {
    assert.equal(
      validatePremiereFileCandidate({
        name: "surprise-2027.mp4",
        type: "video/mp4",
        size: 1024 * 1024 * 12,
      }).ok,
      true
    );

    assert.equal(
      validatePremiereFileCandidate({
        name: "surprise.mov",
        type: "video/quicktime",
        size: 1024 * 500,
      }).ok,
      false
    );

    assert.equal(
      validatePremiereFileCandidate({
        name: "huge.mp4",
        type: "video/mp4",
        size: MAX_PREMIERE_VIDEO_BYTES + 1,
      }).ok,
      false
    );

    assert.equal(
      premiereUploadInitSchema.safeParse({
        filename: "clip.mp4",
        mime_type: "video/mp4",
        file_size_bytes: MAX_PREMIERE_VIDEO_BYTES,
      }).success,
      true
    );

    assert.equal(
      premiereUploadInitSchema.safeParse({
        filename: "clip.avi",
        mime_type: "video/mp4",
        file_size_bytes: 5000,
      }).success,
      false
    );

    assert.equal(
      premiereVideoSaveSchema.safeParse({
        storage_path:
          "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/33333333-3333-4333-8333-333333333333.mp4",
        original_filename: "surprise.mp4",
        mime_type: "video/mp4",
        file_size_bytes: 250000,
        duration_seconds: 65,
        greeting_message: "Happy New Year!",
        reveal_timezone: "Asia/Kolkata",
      }).success,
      true
    );
  });

  it("converts January 1, 2027 12:00 AM midnight accurately across timezones", () => {
    const istUtc = wallClockToUtcIso("2027-01-01", "00:00", "Asia/Kolkata");
    assert.equal(istUtc, "2026-12-31T18:30:00.000Z");
    assert.deepEqual(utcIsoToWallClock(istUtc!, "Asia/Kolkata"), {
      date: "2027-01-01",
      time: "00:00",
    });

    const nyUtc = wallClockToUtcIso("2027-01-01", "00:00", "America/New_York");
    assert.equal(nyUtc, "2027-01-01T05:00:00.000Z");
    assert.deepEqual(utcIsoToWallClock(nyUtc!, "America/New_York"), {
      date: "2027-01-01",
      time: "00:00",
    });

    assert.equal(wallClockToUtcIso("2027-01-01", "00:00", "Invalid/Zone"), null);
    assert.equal(formatFileSizeMB(10485760), "10.00 MB");
    assert.equal(formatVideoDuration(125), "2:05");
  });
});

describe("Christmas 2026 active feature list", () => {
  it("excludes retired Friendship Tree and Secret Santa Detective while preserving active features", () => {
    const keys = CHRISTMAS_FEATURES.map((f) => f.key);
    assert.deepEqual(keys, [
      "unsaid_chapter",
      "virtual_christmas_tree",
      "friendship_awards",
      "christmas_unboxing",
    ]);
    assert.equal(keys.includes("friendship_tree" as never), false);
    assert.equal(keys.includes("secret_santa" as never), false);

    assert.deepEqual(
      CHRISTMAS_TOGGLEABLE_FEATURES.map((f) => f.key),
      ["unsaid_chapter", "friendship_awards", "christmas_unboxing"]
    );
    assert.deepEqual(
      NEW_YEAR_FEATURES.map((f) => f.key),
      ["bestie_check", "prediction_bingo", "resolution_2027", "midnight_premiere"]
    );
  });
});

describe("Cinematic 4K-sourced video assets & component integration", () => {
  it("provides optimized desktop (1080p), mobile (720p), and poster assets for both editions", () => {
    const videosDir = path.join(process.cwd(), "public", "videos");
    const expectedFiles = [
      "christmas-snowfall.mp4",
      "christmas-snowfall-mobile.mp4",
      "christmas-snowfall-poster.jpg",
      "christmas-workspace.mp4",
      "christmas-workspace-mobile.mp4",
      "christmas-workspace-poster.jpg",
      "new-year-fireworks.mp4",
      "new-year-fireworks-mobile.mp4",
      "new-year-fireworks-poster.jpg",
    ];
    for (const file of expectedFiles) {
      const fullPath = path.join(videosDir, file);
      assert.equal(fs.existsSync(fullPath), true, `Missing ${file}`);
      const stat = fs.statSync(fullPath);
      assert.ok(stat.size > 50_000, `${file} is unexpectedly small (${stat.size} bytes)`);
    }
  });

  it("removes decorative 2D side pine tree SVGs from ChristmasFantasyBackdrop while preserving Virtual Tree", () => {
    const backdropSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "components", "cinema", "ChristmasFantasyBackdrop.tsx"),
      "utf8"
    );
    assert.equal(backdropSrc.includes("pineLeftRef"), false);
    assert.equal(backdropSrc.includes("pineRightRef"), false);
    assert.equal(backdropSrc.includes("SIDE_LIGHT_BULBS"), false);
    assert.equal(backdropSrc.includes("CinematicVideoLayer"), true);

    const virtualTreePath = path.join(
      process.cwd(),
      "src",
      "components",
      "dashboard",
      "VirtualChristmasTreeWorkspace.tsx"
    );
    assert.equal(fs.existsSync(virtualTreePath), true);
  });
});

describe("Google OAuth helper validation & callback error mapping", () => {
  it("builds safe internal callback URLs while stripping open redirects and invalid editions", () => {
    const valid = buildAuthCallbackUrl(
      "https://dear2027.example",
      "/dashboard/christmas?space=123",
      "christmas"
    );
    assert.equal(
      valid,
      "https://dear2027.example/auth/callback?next=%2Fdashboard%2Fchristmas%3Fspace%3D123&edition=christmas"
    );

    const sanitized = buildAuthCallbackUrl(
      "https://dear2027.example",
      "//evil.example/phish",
      "invalid-edition"
    );
    assert.equal(
      sanitized,
      "https://dear2027.example/auth/callback?next=%2Fdashboard"
    );
  });

  it("normalizes Google OAuth callback errors into friendly error messages", () => {
    assert.equal(
      normalizeOAuthCallbackError("access_denied", "User denied consent"),
      "oauth_cancelled"
    );
    assert.equal(
      normalizeOAuthCallbackError("validation_failed", "Unsupported provider: provider is not enabled"),
      "oauth_provider_disabled"
    );
    assert.equal(
      normalizeOAuthCallbackError("identity_already_exists", "Email exists"),
      "oauth_account_conflict"
    );
    assert.equal(
      normalizeOAuthCallbackError("bad_code_verifier", "both auth code and code verifier should be non-empty"),
      "oauth_pkce_missing"
    );
    assert.equal(
      normalizeOAuthCallbackError("server_error", "Unexpected error"),
      "auth_callback_failed"
    );

    assert.ok(
      getFriendlyAuthErrorMessage("oauth_cancelled")?.includes("cancelled")
    );
    assert.ok(
      getFriendlyAuthErrorMessage("oauth_provider_disabled")?.includes("Supabase")
    );
    assert.ok(
      getFriendlyAuthErrorMessage("oauth_pkce_missing")?.includes("localhost:3000")
    );
    assert.equal(getFriendlyAuthErrorMessage(null), null);
  });

  it("formats client-side Google OAuth startup errors safely", () => {
    assert.ok(
      formatGoogleOAuthStartError("Unsupported provider: provider is not enabled").includes(
        "Supabase Dashboard"
      )
    );
    assert.ok(
      formatGoogleOAuthStartError("Failed to fetch").includes("connection")
    );
    assert.ok(
      formatGoogleOAuthStartError("Unexpected").includes("Unable to start Google")
    );
  });

  it("configures signInWithOAuth google with account selection prompt and zero client secrets", () => {
    const loginSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "app", "auth", "login", "page.tsx"),
      "utf8"
    );
    assert.equal(loginSrc.includes("signInWithOAuth"), true);
    assert.equal(loginSrc.includes('provider: "google"'), true);
    assert.equal(loginSrc.includes('prompt: "select_account"'), true);
    assert.equal(loginSrc.includes("GOOGLE_CLIENT_SECRET"), false);
    assert.equal(loginSrc.includes("GOCSPX-"), false);
  });
});

describe("Migration 0009 multi-friend security & isolation audit", () => {
  it("uses valid bidirectional unique expression index and least-privilege RLS grants", () => {
    const sql = fs.readFileSync(
      path.join(
        process.cwd(),
        "supabase",
        "migrations",
        "0009_friendships_and_personal_invites.sql"
      ),
      "utf8"
    );

    // Valid expression unique index (not an invalid expression UNIQUE table constraint)
    assert.match(
      sql,
      /CREATE UNIQUE INDEX IF NOT EXISTS friendships_pair_unique_idx\s+ON public\.friendships \(LEAST\(owner_id, friend_id\), GREATEST\(owner_id, friend_id\)\);/
    );
    assert.equal(/UNIQUE\s*\(\s*LEAST\(/i.test(sql), false);

    // Self-friendship check constraint
    assert.ok(sql.includes("CHECK (owner_id <> friend_id)"));

    // Least-privilege grants: authenticated cannot INSERT/UPDATE invite codes or friendships directly
    assert.ok(sql.includes("GRANT SELECT ON public.personal_invite_codes TO authenticated;"));
    assert.ok(sql.includes("GRANT SELECT, DELETE ON public.friendships TO authenticated;"));
    assert.equal(
      /GRANT SELECT, INSERT, UPDATE ON public\.personal_invite_codes TO authenticated;/i.test(sql),
      false
    );
    assert.equal(
      /GRANT SELECT, INSERT, UPDATE, DELETE ON public\.friendships TO authenticated;/i.test(sql),
      false
    );

    // Partial unique indexes preserve personal spaces and isolate per-friend spaces
    assert.ok(sql.includes("WHERE friendship_id IS NULL;"));
    assert.ok(sql.includes("WHERE friendship_id IS NOT NULL;"));

    // Immutability trigger blocks reassigning user_spaces.friendship_id
    assert.ok(sql.includes("IF NEW.friendship_id IS DISTINCT FROM OLD.friendship_id THEN"));

    // Security definer helper guards against null user id and requires accepted status
    assert.ok(sql.includes("SELECT p_user_id IS NOT NULL AND EXISTS"));
    assert.ok(sql.includes("AND f.status = 'accepted'"));
    assert.ok(sql.includes("REVOKE ALL ON FUNCTION public.is_space_participant(uuid, uuid) FROM PUBLIC;"));
  });

  it("enforces cross-friend workspace isolation, self-invite rejection, and authorized deletion", () => {
    const friendshipsSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "lib", "friendships.ts"),
      "utf8"
    );
    const christmasSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "lib", "christmas-features.ts"),
      "utf8"
    );

    // Self-invite rejected
    assert.ok(friendshipsSrc.includes("if (owner.id === accepterId)"));
    // Bidirectional duplicate check before insert
    assert.ok(
      friendshipsSrc.includes(
        "and(owner_id.eq.${owner.id},friend_id.eq.${accepterId}),and(owner_id.eq.${accepterId},friend_id.eq.${owner.id})"
      )
    );
    // Strict participant check on workspace load & deletion (cross-friend access returns 404)
    assert.equal(
      (
        friendshipsSrc.match(
          /owner_id !== userId && [\w.]*friend_id !== userId/g
        ) ?? []
      ).length >= 2,
      true
    );
    // Christmas participant helper checks accepted friendship status
    assert.ok(christmasSrc.includes('friendship.status === "accepted"'));
    assert.ok(
      christmasSrc.includes(
        "(friendship.owner_id === userId || friendship.friend_id === userId)"
      )
    );
  });

  it("isolates uploaded premiere video storage paths per space/owner and cleans them on friendship removal", () => {
    const uploadRouteSrc = fs.readFileSync(
      path.join(
        process.cwd(),
        "src",
        "app",
        "api",
        "spaces",
        "[spaceId]",
        "premiere-video",
        "upload-url",
        "route.ts"
      ),
      "utf8"
    );
    const friendshipsSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "lib", "friendships.ts"),
      "utf8"
    );

    assert.ok(uploadRouteSrc.includes("public: false"));
    assert.ok(
      uploadRouteSrc.includes(
        "${space.id}/${session.user.id}/${crypto.randomUUID()}.mp4"
      )
    );
    assert.ok(friendshipsSrc.includes(".eq(\"friendship_id\", friendshipId)"));
    assert.ok(
      friendshipsSrc.includes(".from(PREMIERE_VIDEO_BUCKET)") &&
        friendshipsSrc.includes(".remove(storagePathsToRemove)")
    );
  });
});

describe("Migration 0011 Received Wishes & Christmas homepage", () => {
  it("validates public visitor wish submissions and rejects unsafe or injected fields", () => {
    assert.deepEqual(
      RECEIVED_WISH_CATEGORIES.map((c) => c.value),
      ["christmas-wishes", "new-year-wishes", "friendship", "thank-you", "other"]
    );

    const valid = receivedWishSubmitSchema.safeParse({
      sender_name: "Priya",
      category: "christmas-wishes",
      message: "Merry Christmas! Wishing you warmth and joy.",
    });
    assert.equal(valid.success, true);

    assert.equal(
      receivedWishSubmitSchema.safeParse({
        sender_name: "   ",
        message: "Hello!",
      }).success,
      false
    );
    assert.equal(
      receivedWishSubmitSchema.safeParse({
        sender_name: "Priya",
        message: "Hello!",
        owner_id: "00000000-0000-0000-0000-000000000000",
      }).success,
      false
    );
    assert.equal(
      receivedWishPatchSchema.safeParse({ is_read: true }).success,
      true
    );
    assert.equal(
      receivedWishPatchSchema.safeParse({ is_read: true, message: "tamper" }).success,
      false
    );
  });

  it("enforces owner-only RLS, zero anon direct access, and Christmas default homepage", () => {
    const sql = fs.readFileSync(
      path.join(process.cwd(), "supabase", "migrations", "0011_received_wishes.sql"),
      "utf8"
    );
    assert.ok(
      sql.includes("REVOKE ALL ON public.received_wishes FROM PUBLIC, anon, authenticated;")
    );
    assert.ok(sql.includes("GRANT SELECT, DELETE ON public.received_wishes TO authenticated;"));
    assert.ok(sql.includes("GRANT UPDATE (is_read) ON public.received_wishes TO authenticated;"));
    assert.ok(sql.includes("USING ((SELECT auth.uid()) = owner_id);"));

    const homeSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "app", "page.tsx"),
      "utf8"
    );
    assert.ok(homeSrc.includes("<ChristmasShowcase />"));

    const guestRoutePath = path.join(
      process.cwd(),
      "src",
      "app",
      "api",
      "guest",
      "[shareCode]",
      "received-wishes",
      "route.ts"
    );
    assert.equal(
      fs.existsSync(guestRoutePath),
      false,
      "Unused guest received-wishes write endpoint should remain retired."
    );
  });
});

describe("Midnight Premiere image magic-byte & extension validation", () => {
  const jpegBytes = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const pngBytes = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
  ]);
  const webpBytes = Uint8Array.from([
    0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]);
  const svgBytes = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>");

  it("accepts genuine JPEG, PNG, and WebP images with matching MIME and extension", () => {
    assert.equal(detectPremiereImageFormat(jpegBytes)?.mime, "image/jpeg");
    assert.equal(detectPremiereImageFormat(pngBytes)?.mime, "image/png");
    assert.equal(detectPremiereImageFormat(webpBytes)?.mime, "image/webp");

    assert.equal(
      validatePremiereImageUpload({
        fileName: "memory.jpeg",
        declaredMime: "image/jpeg",
        bytes: jpegBytes,
      }).ok,
      true
    );
    assert.equal(
      validatePremiereImageUpload({
        fileName: "memory.png",
        declaredMime: "image/png",
        bytes: pngBytes,
      }).ok,
      true
    );
    assert.equal(
      validatePremiereImageUpload({
        fileName: "memory.webp",
        declaredMime: "image/webp",
        bytes: webpBytes,
      }).ok,
      true
    );
  });

  it("rejects spoofed content, mismatched MIME types, mismatched extensions, and invalid sizes", () => {
    assert.equal(detectPremiereImageFormat(svgBytes), null);
    assert.equal(
      validatePremiereImageUpload({
        fileName: "fake.jpg",
        declaredMime: "image/jpeg",
        bytes: svgBytes,
      }).ok,
      false
    );
    assert.equal(
      validatePremiereImageUpload({
        fileName: "mismatch.jpg",
        declaredMime: "image/jpeg",
        bytes: pngBytes,
      }).ok,
      false
    );
    assert.equal(
      validatePremiereImageUpload({
        fileName: "mismatch.png",
        declaredMime: "image/jpeg",
        bytes: jpegBytes,
      }).ok,
      false
    );
    assert.equal(
      validatePremiereImageUpload({
        fileName: "empty.jpg",
        declaredMime: "image/jpeg",
        bytes: new Uint8Array(),
      }).ok,
      false
    );
    assert.equal(
      validatePremiereImageUpload({
        fileName: "huge.jpg",
        declaredMime: "image/jpeg",
        bytes: jpegBytes,
        maxBytes: 4,
      }).ok,
      false
    );
  });

  it("preserves New Year login redirect params safely without open redirects", () => {
    const nyPageSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "app", "dashboard", "new-year", "page.tsx"),
      "utf8"
    );
    assert.ok(nyPageSrc.includes("uuidSchema.safeParse(params.space"));
    assert.ok(nyPageSrc.includes("newYearFeatureKeySchema.safeParse(params.feature"));
    assert.ok(nyPageSrc.includes('query.set("space", initialSpaceId)'));
    assert.ok(nyPageSrc.includes('query.set("feature", initialNewYearTab)'));
    assert.ok(nyPageSrc.includes("/dashboard/new-year?${qs}"));
    assert.equal(
      sanitizeInternalRedirect("//evil.example/steal", "/dashboard"),
      "/dashboard"
    );
  });

  it("cleans up both private video and photo buckets on workspace deletion", () => {
    const deleteRouteSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "app", "api", "spaces", "[spaceId]", "route.ts"),
      "utf8"
    );
    assert.ok(deleteRouteSrc.includes("PREMIERE_VIDEO_BUCKET"));
    assert.ok(deleteRouteSrc.includes("PREMIERE_PHOTO_BUCKET"));
    assert.ok(deleteRouteSrc.includes("photoPathsToClean"));
  });

  it("enforces Option B Unsaid Chapter two-way participant auth with author-only delete", () => {
    const unsaidRouteSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "app", "api", "spaces", "[spaceId]", "unsaid", "route.ts"),
      "utf8"
    );
    assert.ok(unsaidRouteSrc.includes("getChristmasParticipantContext"));
    const postSection = unsaidRouteSrc.slice(unsaidRouteSrc.indexOf("export async function POST"));
    assert.ok(!postSection.includes('if (access.ctx.role !== "owner")'));

    const entryRouteSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "app", "api", "christmas-entries", "[entryId]", "route.ts"),
      "utf8"
    );
    assert.ok(entryRouteSrc.includes("const isAuthor = existing.sender_user_id"));
    assert.ok(entryRouteSrc.includes("You can only delete your own messages."));

    const guestWriteSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "app", "api", "guest", "[shareCode]", "christmas", "route.ts"),
      "utf8"
    );
    assert.ok(guestWriteSrc.includes("403"));
  });
});
