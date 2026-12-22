import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateGuestRequest } from "@/lib/guest-guard";
import { getAuthenticatedSession } from "@/lib/profiles";
import {
  recordRecipientGiftOpen,
  recordRecipientGiftReplied,
} from "@/lib/recipient-state";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { containsBlockedContent, sanitizeUserText } from "@/lib/safety/moderation";
import { notifySpaceOwner } from "@/lib/spaces";

const uuidSchema = z.string().uuid();

const guestGiftActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("open") }).strict(),
  z
    .object({
      action: z.literal("reply"),
      reply_message: z
        .string()
        .transform((v) => sanitizeUserText(v))
        .refine((v) => v.length >= 2 && v.length <= 600, {
          message: "Reply must be between 2 and 600 characters.",
        })
        .refine((v) => !containsBlockedContent(v), {
          message: "Reply contains unsafe language.",
        }),
      sender_alias: z
        .string()
        .transform((v) => sanitizeUserText(v))
        .refine((v) => v.length <= 32, {
          message: "Name must be 32 characters or fewer.",
        })
        .optional(),
    })
    .strict(),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string; giftId: string }> }
) {
  try {
    const { shareCode, giftId } = await context.params;
    if (!uuidSchema.safeParse(giftId).success) {
      return jsonError("Invalid gift identifier.", 400);
    }

    const parsed = await parseJsonBody(request, guestGiftActionSchema);
    if (!parsed.ok) return parsed.response;

    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: `guest:gift:${parsed.data.action}`,
      windowSeconds: 60,
      maxRequests: 25,
      expectedEdition: "christmas",
      requiredFeatureKey: "christmas_unboxing",
      requirePasscode: false,
      requireAcceptingResponses: false,
    });

    if (!guard.ok) {
      return guard.response;
    }

    const admin = createSupabaseAdminClient();
    const { data: gift, error: selErr } = await (admin as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          eq: (c: string, v: string) => {
            eq: (c2: string, v2: string) => {
              maybeSingle: () => Promise<{
                data: {
                  id: string;
                  space_id: string;
                  owner_id: string;
                  recipient_label: string;
                  gift_message: string | null;
                  unlock_at: string | null;
                  status: "not_opened" | "opened" | "replied";
                  first_opened_at: string | null;
                  open_count: number;
                } | null;
                error: { code?: string; message?: string } | null;
              }>;
            };
          };
        };
      };
    })
      .from("unboxing_links")
      .select(
        "id, space_id, owner_id, recipient_label, gift_message, unlock_at, status, first_opened_at, open_count"
      )
      .eq("id", giftId)
      .eq("space_id", guard.space.id)
      .maybeSingle();

    if (selErr || !gift) {
      return jsonError("Gift not found.", 404);
    }

    // Strict server-time unlock enforcement
    const nowIso = new Date().toISOString();
    const isUnlocked = !gift.unlock_at || Date.parse(gift.unlock_at) <= Date.now();
    if (!isUnlocked) {
      return jsonError(
        "This gift is still locked until its scheduled opening time.",
        403
      );
    }

    const session = await getAuthenticatedSession();
    const viewerUserId = session?.user.id ?? null;

    if (parsed.data.action === "open") {
      // Track opened status strictly per authenticated recipient (never globally!)
      let nextStatus: "opened" | "replied" = "opened";
      let firstOpenedAt = nowIso;
      let isFirstOpen = false;

      if (viewerUserId && viewerUserId !== gift.owner_id) {
        const tracked = await recordRecipientGiftOpen({
          spaceId: guard.space.id,
          giftId: gift.id,
          recipientUserId: viewerUserId,
        });
        if (tracked.ok) {
          nextStatus = tracked.status;
          firstOpenedAt = tracked.firstOpenedAt;
          isFirstOpen = tracked.isFirstOpen;
        }
      }

      if (isFirstOpen) {
        await notifySpaceOwner({
          userId: gift.owner_id,
          edition: "christmas",
          featureKey: "christmas_unboxing",
          title: "Christmas gift opened!",
          body: `"${gift.recipient_label}" was just unwrapped!`,
        });
      }

      return jsonOk({
        opened: true,
        status: nextStatus,
        gift_message: gift.gift_message,
        first_opened_at: firstOpenedAt,
        serverNow: nowIso,
      });
    }

    // Reply action (only after unlocked)
    const alias =
      parsed.data.sender_alias && parsed.data.sender_alias.length > 0
        ? parsed.data.sender_alias
        : "Your Friend";

    const replyInsert: Record<string, unknown> = {
      unboxing_link_id: gift.id,
      space_id: guard.space.id,
      owner_id: gift.owner_id,
      edition: "christmas",
      sender_alias: alias,
      reply_message: parsed.data.reply_message,
    };
    if (viewerUserId) {
      replyInsert.recipient_user_id = viewerUserId;
    }

    const { data: replyRow, error: repErr } = await (admin as unknown as {
      from: (t: string) => {
        insert: (p: Record<string, unknown>) => {
          select: (cols: string) => {
            maybeSingle: () => Promise<{
              data: {
                id: string;
                sender_alias: string;
                reply_message: string;
                created_at: string;
              } | null;
              error: { code?: string; message?: string } | null;
            }>;
          };
        };
      };
    })
      .from("unboxing_replies")
      .insert(replyInsert)
      .select("id, sender_alias, reply_message, created_at")
      .maybeSingle();

    if (repErr || !replyRow) {
      return jsonError("Unable to send reply right now.", 400);
    }

    // Update replied status strictly per authenticated recipient (never globally!)
    if (viewerUserId && viewerUserId !== gift.owner_id) {
      await recordRecipientGiftReplied({
        spaceId: guard.space.id,
        giftId: gift.id,
        recipientUserId: viewerUserId,
      });
    }

    await notifySpaceOwner({
      userId: gift.owner_id,
      edition: "christmas",
      featureKey: "christmas_unboxing",
      title: `New reply on "${gift.recipient_label}"`,
      body: parsed.data.reply_message.slice(0, 140),
    });

    return jsonOk({ replied: true, reply: replyRow, status: "replied" }, 201);
  } catch {
    return jsonError("Unable to process gift action right now.", 503);
  }
}

export async function PUT() {
  return jsonError("Only the workspace owner can modify gifts.", 403);
}

export async function PATCH() {
  return jsonError("Only the workspace owner can modify gifts.", 403);
}

export async function DELETE() {
  return jsonError("Only the workspace owner can delete gifts.", 403);
}
