import { z } from "zod";
import type { Json } from "@/types/database";

/**
 * Deterministic, zero-cost safety & input validation helpers aligned
 * with PostgreSQL CHECK and byte-size constraints in migrations 0001-0006.
 */

const BLOCKED_PHRASES = [
  "kill yourself",
  "self harm",
  "self-harm",
  "suicide",
  "hope you die",
  "you should die",
  "go die",
  "drop dead",
] as const;

const BLOCKED_WORD_PATTERNS: readonly RegExp[] = [
  /\bkys\b/i,
  /\bdie\b/i,
];

import {
  MAX_PREMIERE_DURATION_SECONDS,
  MAX_PREMIERE_VIDEO_BYTES,
  isValidIanaTimeZone,
} from "../premiere-video";

export function sanitizeUserText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export function containsBlockedContent(text: string): boolean {
  const normalized = sanitizeUserText(text).toLowerCase();
  if (BLOCKED_PHRASES.some((phrase) => normalized.includes(phrase))) {
    return true;
  }
  return BLOCKED_WORD_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function utf8ByteSize(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

const jsonValueSchema: z.ZodType<Json> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(jsonValueSchema),
  ])
);

function createSafeTextSchema(
  minLen: number,
  maxLen: number,
  label: string
) {
  return z
    .string()
    .transform(sanitizeUserText)
    .pipe(
      z
        .string()
        .min(minLen, `${label} must be at least ${minLen} character(s).`)
        .max(maxLen, `${label} must be ${maxLen} characters or fewer.`)
        .refine((val) => !containsBlockedContent(val), {
          message: `Please keep ${label.toLowerCase()} respectful and community-safe.`,
        })
    );
}

// Preserved public schemas
export const safeAliasSchema = createSafeTextSchema(1, 32, "Name or alias");
export const safeMessageSchema = createSafeTextSchema(2, 600, "Message");

// 0001: profiles
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9_]{3,24}$/,
    "Username must be 3-24 characters using lowercase letters, numbers, or underscores."
  );

export const displayNameSchema = createSafeTextSchema(1, 40, "Display name");

export const studentTagSchema = z
  .union([
    z.null(),
    z
      .string()
      .transform(sanitizeUserText)
      .transform((val) => (val.length === 0 ? null : val))
      .pipe(
        z
          .string()
          .max(40, "Profile tag must be 40 characters or fewer.")
          .refine((val) => !containsBlockedContent(val), {
            message: "Please keep profile tag respectful and community-safe.",
          })
          .nullable()
      ),
  ])
  .optional();

export const avatarUrlSchema = z
  .union([
    z.null(),
    z
      .string()
      .trim()
      .max(300, "Avatar URL must be 300 characters or fewer.")
      .url("Avatar URL must be a valid URL.")
      .refine((u) => u.startsWith("https://"), {
        message: "Avatar URL must use HTTPS.",
      }),
  ])
  .optional();

export const seasonalEditionSchema = z.enum(["christmas", "new-year"]);

export const profileUpdateSchema = z
  .object({
    username: usernameSchema.optional(),
    display_name: displayNameSchema.optional(),
    avatar_url: avatarUrlSchema,
    student_tag: studentTagSchema,
    preferred_edition: seasonalEditionSchema.optional(),
  })
  .strict();

// 0002: user_spaces & space_features
export const shareCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{10,24}$/, "Invalid share code format.");

export const seasonYearSchema = z
  .number()
  .int()
  .min(2026)
  .max(2100);

export const spaceTitleSchema = z.union([
  z.null(),
  z
    .string()
    .transform(sanitizeUserText)
    .transform((val) => (val.length === 0 ? null : val))
    .pipe(
      z
        .string()
        .min(1)
        .max(60, "Space title must be 60 characters or fewer.")
        .refine((val) => !containsBlockedContent(val), {
          message: "Please choose a kind, community-friendly title.",
        })
        .nullable()
    ),
]);

export const passcodeInputSchema = z.union([
  z.null(),
  z
    .string()
    .trim()
    .min(4, "Passcode must be at least 4 characters.")
    .max(32, "Passcode must be 32 characters or fewer."),
]);

export const christmasFeatureKeySchema = z.enum([
  "unsaid_chapter",
  "friendship_tree",
  "secret_santa",
  "friendship_awards",
  "christmas_unboxing",
]);

export const newYearFeatureKeySchema = z.enum([
  "bestie_check",
  "wrapped_2026",
  "prediction_bingo",
  "resolution_2027",
  "midnight_premiere",
]);

export const featureKeySchema = z.union([
  christmasFeatureKeySchema,
  newYearFeatureKeySchema,
]);

export const customPromptSchema = z.union([
  z.null(),
  z
    .string()
    .transform(sanitizeUserText)
    .transform((val) => (val.length === 0 ? null : val))
    .pipe(
      z
        .string()
        .max(160, "Custom prompt must be 160 characters or fewer.")
        .refine((val) => !containsBlockedContent(val), {
          message: "Custom prompt must remain respectful and community-safe.",
        })
        .nullable()
    ),
]);

export const featureConfigJsonSchema = z
  .record(jsonValueSchema)
  .refine((obj) => utf8ByteSize(obj) <= 7500, {
    message: "Feature configuration exceeds size limit.",
  });

export const spaceCreateSchema = z
  .object({
    edition: seasonalEditionSchema,
    season_year: seasonYearSchema.default(2027),
    title: spaceTitleSchema.optional(),
    passcode: passcodeInputSchema.optional(),
  })
  .strict();

export const premiereTimezoneSchema = z
  .string()
  .trim()
  .min(2, "Timezone is required.")
  .max(80, "Timezone identifier is too long.")
  .refine((val) => isValidIanaTimeZone(val), {
    message: "Please select a valid IANA timezone.",
  });

export const spaceUpdateSchema = z
  .object({
    title: spaceTitleSchema.optional(),
    passcode: passcodeInputSchema.optional(),
    accepting_responses: z.boolean().optional(),
    unboxing_unlocked: z.boolean().optional(),
    unlock_at: z.string().datetime({ offset: true }).nullable().optional(),
    premiere_timezone: premiereTimezoneSchema.optional(),
  })
  .strict();

export const spaceFeatureUpsertSchema = z
  .object({
    feature_key: featureKeySchema,
    is_enabled: z.boolean().optional(),
    custom_prompt: customPromptSchema.optional(),
    config_json: featureConfigJsonSchema.optional(),
  })
  .strict();

// 0003: christmas_entries
export const christmasSubmissionFeatureKeySchema = z.enum([
  "unsaid_chapter",
  "friendship_tree",
  "secret_santa",
  "friendship_awards",
]);

export const christmasEntryPayloadSchema = z
  .record(jsonValueSchema)
  .refine((obj) => utf8ByteSize(obj) <= 3800, {
    message: "Submission details exceed allowed size.",
  });

export const christmasEntrySubmissionSchema = z
  .object({
    feature_key: christmasSubmissionFeatureKeySchema,
    sender_alias: safeAliasSchema,
    is_anonymous: z.boolean().default(true),
    message: safeMessageSchema,
    payload: christmasEntryPayloadSchema.default({}),
    passcode: z.string().trim().max(32).optional(),
  })
  .strict();

export const christmasEntryOwnerUpdateSchema = z
  .object({
    is_opened: z.boolean().optional(),
    is_hidden: z.boolean().optional(),
    owner_guess: z
      .union([
        z.null(),
        z
          .string()
          .transform(sanitizeUserText)
          .transform((v) => (v.length === 0 ? null : v))
          .pipe(
            z
              .string()
              .max(40, "Guess must be 40 characters or fewer.")
              .refine((v) => !containsBlockedContent(v), {
                message: "Please keep guesses respectful.",
              })
              .nullable()
          ),
      ])
      .optional(),
  })
  .strict();

// 0004: bestie_quizzes, bestie_attempts, wrapped_contributions
export const bestieQuestionOptionIndexSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);

export const bestieQuestionSchema = z
  .object({
    prompt: createSafeTextSchema(3, 200, "Question prompt"),
    options: z.tuple([
      createSafeTextSchema(1, 100, "Option 1"),
      createSafeTextSchema(1, 100, "Option 2"),
      createSafeTextSchema(1, 100, "Option 3"),
      createSafeTextSchema(1, 100, "Option 4"),
    ]),
    correctIndex: bestieQuestionOptionIndexSchema,
  })
  .strict();

export const bestieQuizWriteSchema = z
  .object({
    title: createSafeTextSchema(1, 80, "Quiz title").default("Bestie Check"),
    questions: z
      .array(bestieQuestionSchema)
      .min(1, "Add at least 1 question.")
      .max(20, "Maximum 20 questions allowed.")
      .refine(
        (questions) => {
          const seen = new Set<string>();
          for (const q of questions) {
            const key = q.prompt.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
          }
          return true;
        },
        { message: "Duplicate quiz questions are not allowed." }
      )
      .refine((q) => utf8ByteSize(q) <= 30000, {
        message: "Quiz questions exceed allowed size.",
      }),
    expected_updated_at: z.string().min(10).max(64).nullable().optional(),
  })
  .strict();

export const bestieAttemptSubmissionSchema = z
  .object({
    guest_name: safeAliasSchema,
    answers: z
      .array(bestieQuestionOptionIndexSchema)
      .min(1)
      .max(20),
    passcode: z.string().trim().max(32).optional(),
  })
  .strict();

export const wrappedContributionSchema = z
  .object({
    contributor_alias: safeAliasSchema,
    core_memory: createSafeTextSchema(2, 280, "Core memory"),
    one_word: createSafeTextSchema(1, 24, "One-word vibe"),
    song_or_vibe: createSafeTextSchema(1, 60, "Song or vibe"),
    passcode: z.string().trim().max(32).optional(),
  })
  .strict();

// 0005: prediction_bingo_boards, prediction_bingo_stamps, resolutions
export const bingoPredictionCategorySchema = z.enum([
  "PERSONAL LIFE",
  "FRIENDSHIP & RELATIONSHIPS",
  "FUN & ADVENTURE",
  "LIFESTYLE",
  "UNEXPECTED MOMENTS",
  "ACHIEVEMENTS",
]);

export const bingoTileSchema = z
  .object({
    index: z.number().int().min(0).max(15),
    label: createSafeTextSchema(1, 80, "Bingo tile"),
    is_completed_by_owner: z.boolean(),
    emoji: z.string().trim().min(1).max(12).optional(),
    category: bingoPredictionCategorySchema.optional(),
  })
  .strict();

export const bingoBoardWriteSchema = z
  .object({
    tiles: z
      .array(bingoTileSchema)
      .length(16, "Prediction Bingo requires all 16 tiles.")
      .refine(
        (tiles) => new Set(tiles.map((t) => t.index)).size === 16,
        "Bingo tile indices 0-15 must be unique."
      )
      .refine(
        (tiles) =>
          new Set(tiles.map((t) => t.label.trim().toLowerCase())).size === 16,
        "All 16 Bingo predictions must be unique."
      )
      .refine((tiles) => utf8ByteSize(tiles) <= 15000, {
        message: "Bingo tiles exceed allowed size.",
      }),
    expected_updated_at: z.string().min(10).max(64).nullable().optional(),
  })
  .strict();

export const bingoStampSubmissionSchema = z
  .object({
    guest_alias: safeAliasSchema,
    selected_indices: z
      .array(z.number().int().min(0).max(15))
      .min(1, "Select at least 1 bingo tile.")
      .max(16, "You can select up to 16 bingo tiles.")
      .refine(
        (arr) => new Set(arr).size === arr.length,
        "Duplicate bingo tile selections are not allowed."
      ),
    custom_prediction: z
      .union([
        z.null(),
        z
          .string()
          .transform(sanitizeUserText)
          .transform((val) => (val.length === 0 ? null : val))
          .pipe(
            z
              .string()
              .max(120, "Custom prediction must be 120 characters or fewer.")
              .refine((val) => !containsBlockedContent(val), {
                message: "Please keep predictions kind and community-friendly.",
              })
              .nullable()
          ),
      ])
      .optional(),
    passcode: z.string().trim().max(32).optional(),
  })
  .strict();

export const resolutionCategorySchema = z.enum([
  "academics",
  "health",
  "career",
  "friendships",
  "creative",
  "personal",
]);

export const resolutionCreateSchema = z
  .object({
    title: createSafeTextSchema(1, 120, "Resolution"),
    category: resolutionCategorySchema.default("personal"),
    is_private: z.boolean().default(true),
    sort_order: z.number().int().min(-32768).max(32767).default(0),
  })
  .strict();

export const resolutionUpdateSchema = z
  .object({
    title: createSafeTextSchema(1, 120, "Resolution").optional(),
    category: resolutionCategorySchema.optional(),
    is_completed: z.boolean().optional(),
    is_private: z.boolean().optional(),
    sort_order: z.number().int().min(-32768).max(32767).optional(),
  })
  .strict();

// 0006: moderation_reports
export const ownerModerationTargetTableSchema = z.enum([
  "christmas_entries",
  "bestie_attempts",
  "wrapped_contributions",
  "prediction_bingo_stamps",
]);

export const guestModerationTargetTableSchema = z.enum([
  "user_spaces",
  "bestie_quizzes",
  "prediction_bingo_boards",
]);

export const moderationReasonSchema = createSafeTextSchema(
  3,
  200,
  "Report reason"
);

export const moderationOwnerReportSchema = z
  .object({
    target_table: ownerModerationTargetTableSchema,
    target_id: z.string().uuid("Invalid target id."),
    reason: moderationReasonSchema,
  })
  .strict();

export const moderationGuestReportSchema = z
  .object({
    target_table: guestModerationTargetTableSchema,
    target_id: z.string().uuid("Invalid target id."),
    reason: moderationReasonSchema,
  })
  .strict();

export const hideToggleSchema = z
  .object({
    is_hidden: z.boolean(),
  })
  .strict();

// 0007: Friendship Tree, Friendship Awards & Christmas Unboxing
export const friendshipTreeItemTypeSchema = z.enum([
  "ornament",
  "memory",
  "milestone",
  "photo",
]);

export const friendshipTreePhotoUrlSchema = z
  .union([
    z.null(),
    z
      .string()
      .trim()
      .transform((val) => (val.length === 0 ? null : val))
      .pipe(
        z
          .string()
          .max(500, "Photo URL must be 500 characters or fewer.")
          .url("Photo URL must be a valid URL.")
          .refine((u) => u.startsWith("https://"), {
            message: "Photo URL must use HTTPS.",
          })
          .nullable()
      ),
  ])
  .optional();

export const friendshipTreeMilestoneDateSchema = z
  .union([
    z.null(),
    z
      .string()
      .trim()
      .transform((val) => (val.length === 0 ? null : val))
      .pipe(
        z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, "Milestone date must use YYYY-MM-DD format.")
          .nullable()
      ),
  ])
  .optional();

export const friendshipTreeOrnamentStyleSchema = z
  .union([
    z.null(),
    z
      .string()
      .transform(sanitizeUserText)
      .transform((val) => (val.length === 0 ? null : val))
      .pipe(
        z
          .string()
          .max(40, "Ornament style must be 40 characters or fewer.")
          .refine((val) => !containsBlockedContent(val), {
            message: "Please keep ornament style respectful.",
          })
          .nullable()
      ),
  ])
  .optional();

export const friendshipTreeItemCreateSchema = z
  .object({
    item_type: friendshipTreeItemTypeSchema.default("memory"),
    title: createSafeTextSchema(1, 80, "Title"),
    content: createSafeTextSchema(1, 600, "Memory or note"),
    ornament_style: friendshipTreeOrnamentStyleSchema,
    milestone_date: friendshipTreeMilestoneDateSchema,
    photo_url: friendshipTreePhotoUrlSchema,
  })
  .strict();

export const friendshipTreeItemUpdateSchema = z
  .object({
    version: z.number().int().min(1, "Item version is required."),
    item_type: friendshipTreeItemTypeSchema.optional(),
    title: createSafeTextSchema(1, 80, "Title").optional(),
    content: createSafeTextSchema(1, 600, "Memory or note").optional(),
    ornament_style: friendshipTreeOrnamentStyleSchema,
    milestone_date: friendshipTreeMilestoneDateSchema,
    photo_url: friendshipTreePhotoUrlSchema,
  })
  .strict();

export const friendshipAwardCategorySchema = z.enum([
  "funny",
  "friendship",
  "special",
]);

export const friendshipAwardPersonalMessageSchema = z
  .union([
    z.null(),
    z
      .string()
      .transform(sanitizeUserText)
      .transform((val) => (val.length === 0 ? null : val))
      .pipe(
        z
          .string()
          .max(500, "Personal message must be 500 characters or fewer.")
          .refine((val) => !containsBlockedContent(val), {
            message: "Please keep personal messages respectful and community-safe.",
          })
          .nullable()
      ),
  ])
  .optional();

export const friendshipAwardCreateSchema = z
  .object({
    award_key: z
      .union([
        z.null(),
        z.string().trim().regex(/^[a-z0-9_]{2,60}$/, "Invalid award key."),
      ])
      .optional(),
    category: friendshipAwardCategorySchema,
    title: createSafeTextSchema(2, 80, "Award title"),
    description: createSafeTextSchema(2, 200, "Award description"),
    personal_message: friendshipAwardPersonalMessageSchema,
    recipient_name: createSafeTextSchema(1, 40, "Recipient name").optional(),
    is_custom: z.boolean().default(false),
  })
  .strict();

export const friendshipJoinSchema = z
  .object({
    invite_code: shareCodeSchema,
  })
  .strict();

export const unboxingLinkCreateSchema = z
  .object({
    recipient_label: createSafeTextSchema(1, 60, "Recipient label"),
  })
  .strict();

export const unboxingOpenTrackSchema = z
  .object({
    link_token: shareCodeSchema.optional(),
    passcode: z.string().trim().max(32).optional(),
  })
  .strict();

export const unboxingReplyCreateSchema = z
  .object({
    link_token: shareCodeSchema.optional(),
    sender_alias: z
      .string()
      .transform(sanitizeUserText)
      .transform((v) => (v.length === 0 ? "Someone Special" : v))
      .pipe(safeAliasSchema)
      .default("Someone Special"),
    reply_message: createSafeTextSchema(2, 600, "Reply"),
    passcode: z.string().trim().max(32).optional(),
  })
  .strict();

// 0008: Virtual Christmas Tree
export const virtualTreeThemeSchema = z.enum([
  "classic_christmas",
  "golden_christmas",
  "candy_cane",
  "winter_wonderland",
  "colorful_christmas",
]);

export const virtualTreeDecorationTypeSchema = z.enum([
  "ornament",
  "star",
  "bell",
  "ribbon",
  "gift_box",
]);

export const virtualTreeDecorationShapeSchema = z.enum([
  "bauble",
  "star",
  "bell",
  "heart",
  "snowflake",
  "ribbon",
  "gift",
]);

export const virtualTreeDecorationColorSchema = z.enum([
  "crimson",
  "gold",
  "emerald",
  "ivory",
  "candy",
  "ice_blue",
  "violet",
  "amber",
]);

export const virtualTreeInitialsSchema = z
  .union([
    z.null(),
    z
      .string()
      .transform(sanitizeUserText)
      .transform((val) => (val.length === 0 ? null : val))
      .pipe(
        z
          .string()
          .max(6, "Initials must be 6 characters or fewer.")
          .refine((val) => !containsBlockedContent(val), {
            message: "Please keep initials respectful.",
          })
          .nullable()
      ),
  ])
  .optional();

export const virtualTreeConfigUpdateSchema = z
  .object({
    version: z.number().int().min(1, "Config version is required."),
    theme: virtualTreeThemeSchema.optional(),
    lights_on: z.boolean().optional(),
    snowfall_on: z.boolean().optional(),
    star_greeting: createSafeTextSchema(1, 200, "Star greeting").optional(),
  })
  .strict();

export const virtualTreeDecorationCreateSchema = z
  .object({
    decoration_type: virtualTreeDecorationTypeSchema.default("ornament"),
    shape: virtualTreeDecorationShapeSchema.default("bauble"),
    color: virtualTreeDecorationColorSchema.default("crimson"),
    message: createSafeTextSchema(1, 400, "Decoration message"),
    author_initials: virtualTreeInitialsSchema,
    photo_url: friendshipTreePhotoUrlSchema,
    pos_x: z.number().min(8).max(92).default(50),
    pos_y: z.number().min(8).max(95).default(50),
  })
  .strict();

export const virtualTreeDecorationUpdateSchema = z
  .object({
    version: z.number().int().min(1, "Decoration version is required."),
    decoration_type: virtualTreeDecorationTypeSchema.optional(),
    shape: virtualTreeDecorationShapeSchema.optional(),
    color: virtualTreeDecorationColorSchema.optional(),
    message: createSafeTextSchema(1, 400, "Decoration message").optional(),
    author_initials: virtualTreeInitialsSchema,
    photo_url: friendshipTreePhotoUrlSchema,
    pos_x: z.number().min(8).max(92).optional(),
    pos_y: z.number().min(8).max(95).optional(),
  })
  .strict();

// 0008: New Year Midnight Premiere Video
export const premiereUploadInitSchema = z
  .object({
    filename: z
      .string()
      .trim()
      .min(5, "Valid MP4 filename required.")
      .max(180, "Filename is too long.")
      .refine((v) => v.toLowerCase().endsWith(".mp4"), {
        message: "Only .mp4 video files are supported.",
      }),
    mime_type: z.literal("video/mp4", {
      errorMap: () => ({ message: "Only video/mp4 MIME type is supported." }),
    }),
    file_size_bytes: z
      .number()
      .int()
      .min(1, "Video file cannot be empty.")
      .max(MAX_PREMIERE_VIDEO_BYTES, "Video must be 50 MB or smaller."),
  })
  .strict();

export const premiereGreetingSchema = z
  .union([
    z.null(),
    z
      .string()
      .transform(sanitizeUserText)
      .transform((v) => (v.length === 0 ? null : v))
      .pipe(
        z
          .string()
          .max(500, "Greeting message must be 500 characters or fewer.")
          .refine((val) => !containsBlockedContent(val), {
            message: "Please keep your New Year greeting warm and safe.",
          })
          .nullable()
      ),
  ])
  .optional();

export const premiereVideoSaveSchema = z
  .object({
    storage_path: z
      .string()
      .trim()
      .regex(
        /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.mp4$/i,
        "Invalid storage path."
      ),
    original_filename: createSafeTextSchema(1, 180, "Filename").refine(
      (v) => v.toLowerCase().endsWith(".mp4"),
      { message: "Filename must end with .mp4." }
    ),
    mime_type: z.literal("video/mp4"),
    file_size_bytes: z
      .number()
      .int()
      .min(1)
      .max(MAX_PREMIERE_VIDEO_BYTES, "Video must be 50 MB or smaller."),
    duration_seconds: z
      .number()
      .positive()
      .max(MAX_PREMIERE_DURATION_SECONDS)
      .nullable()
      .optional(),
    greeting_message: premiereGreetingSchema,
    reveal_timezone: premiereTimezoneSchema.default("Asia/Kolkata"),
  })
  .strict();

export const premiereVideoPatchSchema = z
  .object({
    greeting_message: premiereGreetingSchema,
    reveal_timezone: premiereTimezoneSchema.optional(),
    unlock_at: z.string().datetime({ offset: true }).nullable().optional(),
    unboxing_unlocked: z.boolean().optional(),
  })
  .strict();

export const premiereGuestPlaybackSchema = z
  .object({
    passcode: z.string().trim().max(32).optional(),
  })
  .strict();
