import { z } from "zod";
import { containsBlockedContent } from "@/lib/safety/moderation";

export const PREMIERE_PHOTO_BUCKET = "midnight-premiere-photos";
export const MAX_PREMIERE_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB per photo
export const MAX_PREMIERE_SLIDES = 10;
export const MAX_PREMIERE_REACTIONS = 25;
export const ALLOWED_PREMIERE_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const PREMIERE_MUSIC_TRACKS = [
  { key: "piano", label: "Soft Cinema Piano" },
  { key: "starlight", label: "Golden Starlight" },
  { key: "none", label: "No Background Music" },
] as const;

export type PremiereMusicTrack = (typeof PREMIERE_MUSIC_TRACKS)[number]["key"];

export const PREMIERE_REACTION_OPTIONS = [
  { key: "loved_it", emoji: "❤️", label: "Loved it" },
  { key: "emotional", emoji: "🥹", label: "Emotional" },
  { key: "laughed", emoji: "😂", label: "Made me laugh" },
  { key: "speechless", emoji: "😭", label: "Speechless" },
  { key: "unforgettable", emoji: "✨", label: "Unforgettable" },
] as const;

export type PremiereReactionKey =
  (typeof PREMIERE_REACTION_OPTIONS)[number]["key"];

export interface PremiereSlideStored {
  id: string;
  storage_path: string;
  caption: string;
}

export interface PremiereSlideSigned {
  id: string;
  url: string;
  caption: string;
  storage_path?: string;
}

export interface PremiereReactionStored {
  id: string;
  reaction_key: PremiereReactionKey;
  guest_name: string;
  created_at: string;
}

export interface PremiereExperienceConfig {
  premiere_title: string;
  opening_message: string;
  final_message: string;
  music_track: PremiereMusicTrack;
  music_url: string;
  slides: PremiereSlideStored[];
  reactions: PremiereReactionStored[];
}

export interface PublicPremiereExperience {
  premiere_title: string;
  opening_message: string;
  final_message: string;
  music_track: PremiereMusicTrack;
  music_url: string;
}

export const DEFAULT_PREMIERE_EXPERIENCE: PremiereExperienceConfig = {
  premiere_title: "Our Story – A Little Piece of Forever",
  opening_message: "Every photograph holds a moment we will never forget.",
  final_message: "Some moments become memories. Some people become forever.",
  music_track: "piano",
  music_url: "",
  slides: [],
  reactions: [],
};

function safeTextField(maxLen: number, label: string, allowEmpty = true) {
  return z
    .string()
    .transform((v) => v.replace(/\r\n/g, "\n").trim())
    .pipe(
      z
        .string()
        .min(allowEmpty ? 0 : 1, `${label} is required.`)
        .max(maxLen, `${label} must be ${maxLen} characters or fewer.`)
        .refine((v) => v.length === 0 || !containsBlockedContent(v), {
          message: `Please keep ${label.toLowerCase()} warm and respectful.`,
        })
    );
}

export const premiereMusicTrackSchema = z.enum(["piano", "starlight", "none"]);

export const premiereExperienceUpdateSchema = z
  .object({
    premiere_title: safeTextField(80, "Premiere title", false),
    opening_message: safeTextField(240, "Opening message", true),
    final_message: safeTextField(240, "Final message", true),
    music_track: premiereMusicTrackSchema.default("piano"),
    music_url: z
      .string()
      .trim()
      .max(300, "Music URL must be 300 characters or fewer.")
      .refine(
        (v) =>
          v.length === 0 ||
          (/^https:\/\/.+/i.test(v) && !v.includes(" ")),
        { message: "Background music URL must be a valid HTTPS link." }
      )
      .default(""),
    slide_order: z.array(z.string().min(1).max(64)).max(MAX_PREMIERE_SLIDES).optional(),
  })
  .strict();

export const premiereReactionKeySchema = z.enum([
  "loved_it",
  "emotional",
  "laughed",
  "speechless",
  "unforgettable",
]);

export const premiereGuestReactionSchema = z
  .object({
    reaction_key: premiereReactionKeySchema,
    guest_name: z
      .string()
      .transform((v) => v.replace(/\s+/g, " ").trim())
      .transform((v) => (v.length === 0 ? "Your Friend" : v))
      .pipe(
        z
          .string()
          .min(1)
          .max(32, "Name must be 32 characters or fewer.")
          .refine((v) => !containsBlockedContent(v), {
            message: "Please use a respectful name.",
          })
      )
      .default("Your Friend"),
    passcode: z.string().trim().max(32).optional(),
  })
  .strict();

export function parsePremiereExperienceConfig(
  raw: unknown
): PremiereExperienceConfig {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const str = (key: string, fallback: string, maxLen: number): string => {
    const val = obj[key];
    return typeof val === "string" && val.trim().length > 0
      ? val.trim().slice(0, maxLen)
      : fallback;
  };
  const strAllowEmpty = (
    key: string,
    fallback: string,
    maxLen: number
  ): string => {
    const val = obj[key];
    return typeof val === "string" ? val.slice(0, maxLen) : fallback;
  };

  // Graceful fallback to earlier keys if an existing row predates this redesign
  const openingFallback =
    typeof obj.opening_intro === "string" && obj.opening_intro.trim().length > 0
      ? obj.opening_intro.trim().slice(0, 240)
      : DEFAULT_PREMIERE_EXPERIENCE.opening_message;

  const musicTrackRaw = obj.music_track;
  const music_track: PremiereMusicTrack =
    musicTrackRaw === "piano" ||
    musicTrackRaw === "starlight" ||
    musicTrackRaw === "none"
      ? musicTrackRaw
      : "piano";

  const music_url =
    typeof obj.music_url === "string" &&
    /^https:\/\/.+/i.test(obj.music_url.trim())
      ? obj.music_url.trim().slice(0, 300)
      : "";

  const slides: PremiereSlideStored[] = [];
  if (Array.isArray(obj.slides)) {
    for (const item of obj.slides) {
      if (slides.length >= MAX_PREMIERE_SLIDES) break;
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      if (
        typeof rec.id === "string" &&
        typeof rec.storage_path === "string" &&
        rec.storage_path.length > 0
      ) {
        slides.push({
          id: rec.id.slice(0, 64),
          storage_path: rec.storage_path.slice(0, 300),
          caption:
            typeof rec.caption === "string" ? rec.caption.slice(0, 120) : "",
        });
      }
    }
  }

  const validKeys = new Set<string>(
    PREMIERE_REACTION_OPTIONS.map((o) => o.key)
  );
  const reactions: PremiereReactionStored[] = [];
  if (Array.isArray(obj.reactions)) {
    for (const item of obj.reactions) {
      if (reactions.length >= MAX_PREMIERE_REACTIONS) break;
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      if (
        typeof rec.id === "string" &&
        typeof rec.reaction_key === "string" &&
        validKeys.has(rec.reaction_key) &&
        typeof rec.created_at === "string"
      ) {
        reactions.push({
          id: rec.id.slice(0, 64),
          reaction_key: rec.reaction_key as PremiereReactionKey,
          guest_name:
            typeof rec.guest_name === "string" && rec.guest_name.trim()
              ? rec.guest_name.trim().slice(0, 32)
              : "Your Friend",
          created_at: rec.created_at,
        });
      }
    }
  }

  return {
    premiere_title: str(
      "premiere_title",
      DEFAULT_PREMIERE_EXPERIENCE.premiere_title,
      80
    ),
    opening_message: strAllowEmpty("opening_message", openingFallback, 240),
    final_message: str(
      "final_message",
      DEFAULT_PREMIERE_EXPERIENCE.final_message,
      240
    ),
    music_track,
    music_url,
    slides,
    reactions,
  };
}

export function toPublicPremiereExperience(
  cfg: PremiereExperienceConfig
): PublicPremiereExperience {
  return {
    premiere_title: cfg.premiere_title,
    opening_message: cfg.opening_message,
    final_message: cfg.final_message,
    music_track: cfg.music_track,
    music_url: cfg.music_url,
  };
}

export function jsonByteSize(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

export interface DetectedPremiereImage {
  mime: (typeof ALLOWED_PREMIERE_IMAGE_TYPES)[number];
  ext: "jpg" | "png" | "webp";
  allowedExtensions: readonly string[];
}

const PREMIERE_IMAGE_FORMATS: Record<
  (typeof ALLOWED_PREMIERE_IMAGE_TYPES)[number],
  DetectedPremiereImage
> = {
  "image/jpeg": {
    mime: "image/jpeg",
    ext: "jpg",
    allowedExtensions: ["jpg", "jpeg"],
  },
  "image/png": {
    mime: "image/png",
    ext: "png",
    allowedExtensions: ["png"],
  },
  "image/webp": {
    mime: "image/webp",
    ext: "webp",
    allowedExtensions: ["webp"],
  },
};

/**
 * Inspects file magic bytes to verify the actual binary format is JPEG, PNG, or WebP.
 * Returns null for unrecognized or truncated payloads (e.g. SVG, HTML, executables).
 */
export function detectPremiereImageFormat(
  bytes: Uint8Array
): DetectedPremiereImage | null {
  // JPEG: FF D8 FF
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return PREMIERE_IMAGE_FORMATS["image/jpeg"];
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return PREMIERE_IMAGE_FORMATS["image/png"];
  }

  // WebP: "RIFF" ???? "WEBP"
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return PREMIERE_IMAGE_FORMATS["image/webp"];
  }

  return null;
}

export function validatePremiereImageUpload(input: {
  fileName?: string | null;
  declaredMime: string;
  bytes: Uint8Array;
  maxBytes?: number;
}):
  | { ok: true; format: DetectedPremiereImage }
  | { ok: false; error: string } {
  const maxBytes = input.maxBytes ?? MAX_PREMIERE_PHOTO_BYTES;

  if (input.bytes.byteLength <= 0 || input.bytes.byteLength > maxBytes) {
    return { ok: false, error: "Photo must be smaller than 5 MB." };
  }

  const normalizedMime = input.declaredMime.trim().toLowerCase();
  if (
    !ALLOWED_PREMIERE_IMAGE_TYPES.includes(
      normalizedMime as (typeof ALLOWED_PREMIERE_IMAGE_TYPES)[number]
    )
  ) {
    return { ok: false, error: "Only JPG, PNG, or WebP photos are supported." };
  }

  const detected = detectPremiereImageFormat(input.bytes);
  if (!detected) {
    return {
      ok: false,
      error: "File contents do not match a valid JPG, PNG, or WebP image.",
    };
  }

  if (detected.mime !== normalizedMime) {
    return {
      ok: false,
      error: "Uploaded file type does not match its actual image format.",
    };
  }

  const cleanName = (input.fileName ?? "").trim();
  const lastDot = cleanName.lastIndexOf(".");
  if (lastDot > 0 && lastDot < cleanName.length - 1) {
    const ext = cleanName.slice(lastDot + 1).toLowerCase();
    if (!detected.allowedExtensions.includes(ext)) {
      return {
        ok: false,
        error: "File extension does not match its actual image format.",
      };
    }
  }

  return { ok: true, format: detected };
}
