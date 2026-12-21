import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { containsBlockedContent, sanitizeUserText } from "@/lib/safety/moderation";
import { getChristmasParticipantContext } from "@/lib/christmas-features";

const uuidSchema = z.string().uuid();

const giftActionSchema = z.discriminatedUnion("action", [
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
    })
    .strict(),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ spaceId: string; giftId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) return jsonError("Authentication required.", 401);

    const { spaceId, giftId } = await context.params;
    if (
      !uuidSchema.safeParse(spaceId).success ||
      !uuidSchema.safeParse(giftId).success
    ) {
      return jsonError("Invalid identifier.", 400);
    }

    const access = await getChristmasParticipantContext(session.user.id, spaceId);
    if (!access.ok) return jsonError(access.message, access.status);

    const parsed = await parseJsonBody(request, giftActionSchema);
    if (!parsed.ok) return parsed.response;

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
                  sender_user_id: string | null;
                  recipient_label: string;
                  gift_message: string | null;
                  unlock_at: string | null;
                  status: "not_opened" | "opened" | "replied";
                  first_opened_at: string | null;
                  replied_at: string | null;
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
        "id, space_id, owner_id, sender_user_id, recipient_label, gift_message, unlock_at, status, first_opened_at, replied_at, open_count"
      )
      .eq("id", giftId)
      .eq("space_id", spaceId)
      .maybeSingle();

    if (selErr || !gift) {
      return jsonError("Gift not found.", 404);
    }

    // Strict server-time check before revealing or replying
    const nowIso = new Date().toISOString();
    const isUnlocked = !gift.unlock_at || Date.parse(gift.unlock_at) <= Date.now();
    if (!isUnlocked) {
      return jsonError(
        "This gift is still locked until its scheduled opening time.",
        403
      );
    }

    if (parsed.data.action === "open") {
      const nextStatus = gift.status === "replied" ? "replied" : "opened";
      const { error: updErr } = await admin
        .from("unboxing_links")
        .update({
          status: nextStatus,
          first_opened_at: gift.first_opened_at ?? nowIso,
          last_opened_at: nowIso,
          open_count: (gift.open_count ?? 0) + 1,
        })
        .eq("id", gift.id)
        .eq("space_id", spaceId);

      if (updErr) {
        return jsonError("Unable to open gift right now.", 400);
      }

      return jsonOk({
        opened: true,
        status: nextStatus,
        gift_message: gift.gift_message,
        first_opened_at: gift.first_opened_at ?? nowIso,
        serverNow: nowIso,
      });
    }

    // Action: reply
    const senderDisplayName =
      access.ctx.role === "owner"
        ? access.ctx.ownerProfile.display_name
        : (access.ctx.partnerProfile?.display_name ?? "Your friend");

    const { data: replyRow, error: repErr } = await admin
      .from("unboxing_replies")
      .insert({
        unboxing_link_id: gift.id,
        space_id: spaceId,
        owner_id: gift.owner_id,
        edition: "christmas",
        sender_alias: senderDisplayName.slice(0, 32),
        reply_message: parsed.data.reply_message,
      })
      .select("id, sender_alias, reply_message, created_at")
      .maybeSingle();

    if (repErr || !replyRow) {
      return jsonError("Unable to send reply right now.", 400);
    }

    await admin
      .from("unboxing_links")
      .update({
        status: "replied",
        replied_at: nowIso,
        first_opened_at: gift.first_opened_at ?? nowIso,
      })
      .eq("id", gift.id)
      .eq("space_id", spaceId);

    return jsonOk({ replied: true, reply: replyRow, status: "replied" }, 201);
  } catch {
    return jsonError("Unable to process gift action right now.", 503);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ spaceId: string; giftId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) return jsonError("Authentication required.", 401);

    const { spaceId, giftId } = await context.params;
    if (
      !uuidSchema.safeParse(spaceId).success ||
      !uuidSchema.safeParse(giftId).success
    ) {
      return jsonError("Invalid identifier.", 400);
    }

    const access = await getChristmasParticipantContext(session.user.id, spaceId);
    if (!access.ok) return jsonError(access.message, access.status);

    const admin = createSupabaseAdminClient();
    const { data: existing } = await (admin as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          eq: (c: string, v: string) => {
            eq: (c2: string, v2: string) => {
              maybeSingle: () => Promise<{
                data: { id: string; owner_id: string; sender_user_id: string | null } | null;
              }>;
            };
          };
        };
      };
    })
      .from("unboxing_links")
      .select("id, owner_id, sender_user_id")
      .eq("id", giftId)
      .eq("space_id", spaceId)
      .maybeSingle();

    if (!existing) return jsonError("Gift not found.", 404);
    if (access.ctx.role !== "owner" || existing.owner_id !== session.user.id) {
      return jsonError("Only the workspace owner can delete gifts.", 403);
    }

    const { error } = await admin
      .from("unboxing_links")
      .delete()
      .eq("id", giftId)
      .eq("space_id", spaceId);

    if (error) return jsonError("Unable to delete gift.", 400);
    return jsonOk({ deleted: true });
  } catch {
    return jsonError("Unable to delete gift right now.", 503);
  }
}
