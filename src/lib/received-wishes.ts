import { z } from "zod";
import { containsBlockedContent, sanitizeUserText } from "@/lib/safety/moderation";
import type { SeasonalEdition } from "@/types/domain";

export type ReceivedWishCategory =
  | "christmas-wishes"
  | "new-year-wishes"
  | "friendship"
  | "thank-you"
  | "other";

export interface ReceivedWishRow {
  id: string;
  space_id: string;
  owner_id: string;
  edition: SeasonalEdition;
  sender_name: string;
  category: ReceivedWishCategory;
  message: string;
  is_read: boolean;
  created_at: string;
}

export const RECEIVED_WISH_CATEGORIES: ReadonlyArray<{
  value: ReceivedWishCategory;
  label: string;
  emoji: string;
}> = [
  { value: "christmas-wishes", label: "Christmas Wishes", emoji: "🎄" },
  { value: "new-year-wishes", label: "New Year Wishes", emoji: "🎆" },
  { value: "friendship", label: "Friendship", emoji: "💛" },
  { value: "thank-you", label: "Thank You", emoji: "🙏" },
  { value: "other", label: "Other", emoji: "✨" },
] as const;

export function getReceivedWishCategoryMeta(cat: ReceivedWishCategory) {
  return (
    RECEIVED_WISH_CATEGORIES.find((c) => c.value === cat) ??
    RECEIVED_WISH_CATEGORIES[4]
  );
}

export function isMissingMigration0011Error(error: {
  code?: string;
  message?: string;
} | null | undefined): boolean {
  if (!error) return false;
  if (
    error.code === "42P01" ||
    error.code === "42703" ||
    error.code === "PGRST205"
  ) {
    return true;
  }
  const msg = (error.message ?? "").toLowerCase();
  return (
    msg.includes("could not find the table") ||
    (msg.includes("relation") && msg.includes("does not exist"))
  );
}

const categoryValues = [
  "christmas-wishes",
  "new-year-wishes",
  "friendship",
  "thank-you",
  "other",
] as const;

export const receivedWishSubmitSchema = z
  .object({
    sender_name: z
      .string()
      .transform((val) => sanitizeUserText(val))
      .refine((val) => val.length >= 1, {
        message: "Please enter your name.",
      })
      .refine((val) => val.length <= 60, {
        message: "Name must be 60 characters or fewer.",
      })
      .refine((val) => !containsBlockedContent(val), {
        message: "Name contains unsafe or inappropriate language.",
      }),
    category: z.enum(categoryValues).optional().default("other"),
    message: z
      .string()
      .transform((val) => sanitizeUserText(val))
      .refine((val) => val.length >= 2, {
        message: "Please write a wish message (at least 2 characters).",
      })
      .refine((val) => val.length <= 800, {
        message: "Message must be 800 characters or fewer.",
      })
      .refine((val) => !containsBlockedContent(val), {
        message: "Message contains unsafe or inappropriate language.",
      }),
    passcode: z.string().max(32).optional(),
  })
  .strict();

export const receivedWishPatchSchema = z
  .object({
    is_read: z.boolean(),
  })
  .strict();
