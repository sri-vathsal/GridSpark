import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { generateShareCode } from "@/lib/passcode";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { containsBlockedContent, sanitizeUserText } from "@/lib/safety/moderation";
import { getChristmasParticipantContext } from "@/lib/christmas-features";
import { getRecipientGiftStatesMap } from "@/lib/recipient-state";
import { notifySpaceOwner } from "@/lib/spaces";

const uuidSchema = z.string().uuid();

const createGiftSchema = z
  .object({
    recipient_label: z
      .string()
      .transform((v) => sanitizeUserText(v))
      .refine((v) => v.length >= 1 && v.length <= 60, {
        message: "Gift title must be between 1 and 60 characters.",
      })
      .refine((v) => !containsBlockedContent(v), {
        message: "Gift title contains unsafe language.",
      }),
    gift_message: z
      .string()
      .transform((v) => sanitizeUserText(v))
      .refine((v) => v.length >= 1 && v.length <= 1200, {
        message: "Gift message must be between 1 and 1200 characters.",
      })
      .refine((v) => !containsBlockedContent(v), {
        message: "Gift message contains unsafe language.",
      }),
    unlock_at: z
      .string()
      .datetime({ offset: true })
      .optional()
      .nullable(),
  })
  .strict();

function isMissing0012Error(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === "42703") return true;
  const msg = (err.message ?? "").toLowerCase();
  return (
    msg.includes("gift_message") ||
    msg.includes("sender_user_id") ||
    (msg.includes("column") && msg.includes("does not exist"))
  );
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ spaceId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) return jsonError("Authentication required.", 401);

    const { spaceId } = await context.params;
    if (!uuidSchema.safeParse(spaceId).success) {
      return jsonError("Invalid space identifier.", 400);
    }

    const access = await getChristmasParticipantContext(session.user.id, spaceId);
    if (!access.ok) return jsonError(access.message, access.status);

    const admin = createSupabaseAdminClient();
    const { data: rows, error } = await (admin as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          eq: (c: string, v: string) => {
            order: (col: string, opts: { ascending: boolean }) => Promise<{
              data: Array<{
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
                created_at: string;
              }> | null;
              error: { code?: string; message?: string } | null;
            }>;
          };
        };
      };
    })
      .from("unboxing_links")
      .select(
        "id, space_id, owner_id, sender_user_id, recipient_label, gift_message, unlock_at, status, first_opened_at, replied_at, created_at"
      )
      .eq("space_id", spaceId)
      .order("created_at", { ascending: false });

    if (isMissing0012Error(error)) {
      return jsonOk({
        gifts: [],
        serverNow: new Date().toISOString(),
        migrationPending: true,
      });
    }
    if (error) {
      return jsonError("Unable to load Christmas gifts.", 500);
    }

    const giftRows = rows ?? [];
    const ids = giftRows.map((g) => g.id);
    const isSpaceOwner = access.ctx.role === "owner";
    const repliesByGift = new Map<
      string,
      Array<{ id: string; sender_alias: string; reply_message: string; created_at: string }>
    >();

    const [replyRes, giftStateMap] = await Promise.all([
      ids.length > 0
        ? (admin as unknown as {
            from: (t: string) => {
              select: (cols: string) => {
                in: (c: string, vals: string[]) => {
                  order: (col: string, opts: { ascending: boolean }) => Promise<{
                    data: Array<{
                      id: string;
                      unboxing_link_id: string;
                      sender_alias: string;
                      reply_message: string;
                      recipient_user_id: string | null;
                      created_at: string;
                    }> | null;
                    error: { code?: string; message?: string } | null;
                  }>;
                };
              };
            };
          })
            .from("unboxing_replies")
            .select(
              "id, unboxing_link_id, sender_alias, reply_message, recipient_user_id, created_at"
            )
            .in("unboxing_link_id", ids)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      isSpaceOwner
        ? Promise.resolve(new Map())
        : getRecipientGiftStatesMap(spaceId, session.user.id),
    ]);

    for (const r of replyRes.data ?? []) {
      // Owner sees all replies; non-owner recipients see ONLY their own replies!
      if (!isSpaceOwner && r.recipient_user_id !== session.user.id) {
        continue;
      }
      const list = repliesByGift.get(r.unboxing_link_id) ?? [];
      list.push({
        id: r.id,
        sender_alias: r.sender_alias,
        reply_message: r.reply_message,
        created_at: r.created_at,
      });
      repliesByGift.set(r.unboxing_link_id, list);
    }

    const nowMs = Date.now();
    const serverNow = new Date(nowMs).toISOString();

    const gifts = giftRows.map((g) => {
      const effectiveSenderId = g.sender_user_id ?? g.owner_id;
      const isSender = effectiveSenderId === session.user.id;
      const isUnlockedByTime = !g.unlock_at || Date.parse(g.unlock_at) <= nowMs;
      const recipientState = !isSender ? giftStateMap.get(g.id) : undefined;
      const statusForViewer = isSender
        ? g.status
        : (recipientState?.status ?? "not_opened");
      const firstOpenedForViewer = isSender
        ? g.first_opened_at
        : (recipientState?.first_opened_at ?? null);
      const repliedAtForViewer = isSender
        ? g.replied_at
        : (recipientState?.replied_at ?? null);
      const isRevealed =
        statusForViewer === "opened" || statusForViewer === "replied";

      // Server-side enforcement: recipients NEVER receive gift_message while locked or unopened for THEM!
      const canReadMessage = isSender || (isUnlockedByTime && isRevealed);

      return {
        id: g.id,
        recipient_label: g.recipient_label,
        gift_message: canReadMessage ? g.gift_message : null,
        unlock_at: g.unlock_at,
        status: statusForViewer,
        is_sender: isSender,
        is_unlocked: isUnlockedByTime,
        first_opened_at: firstOpenedForViewer,
        replied_at: repliedAtForViewer,
        created_at: g.created_at,
        replies: repliesByGift.get(g.id) ?? [],
      };
    });

    return jsonOk({ gifts, serverNow, migrationPending: false });
  } catch {
    return jsonError("Unable to load Christmas gifts right now.", 503);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ spaceId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) return jsonError("Authentication required.", 401);

    const { spaceId } = await context.params;
    if (!uuidSchema.safeParse(spaceId).success) {
      return jsonError("Invalid space identifier.", 400);
    }

    const access = await getChristmasParticipantContext(session.user.id, spaceId);
    if (!access.ok) return jsonError(access.message, access.status);

    // One-way gifting arrangement: only the workspace owner can create, schedule, or send gifts.
    if (access.ctx.role !== "owner") {
      return jsonError("Only the workspace owner can create and send gifts.", 403);
    }

    const parsed = await parseJsonBody(request, createGiftSchema);
    if (!parsed.ok) return parsed.response;

    const admin = createSupabaseAdminClient();
    const { data: inserted, error } = await (admin as unknown as {
      from: (t: string) => {
        insert: (p: Record<string, unknown>) => {
          select: (cols: string) => {
            maybeSingle: () => Promise<{
              data: {
                id: string;
                recipient_label: string;
                gift_message: string | null;
                unlock_at: string | null;
                status: "not_opened" | "opened" | "replied";
                first_opened_at: string | null;
                replied_at: string | null;
                created_at: string;
              } | null;
              error: { code?: string; message?: string } | null;
            }>;
          };
        };
      };
    })
      .from("unboxing_links")
      .insert({
        space_id: access.ctx.space.id,
        owner_id: access.ctx.space.owner_id,
        sender_user_id: session.user.id,
        edition: "christmas",
        recipient_label: parsed.data.recipient_label,
        gift_message: parsed.data.gift_message,
        unlock_at: parsed.data.unlock_at ?? null,
        link_token: generateShareCode(),
        is_default: false,
      })
      .select(
        "id, recipient_label, gift_message, unlock_at, status, first_opened_at, replied_at, created_at"
      )
      .maybeSingle();

    if (isMissing0012Error(error)) {
      return jsonError(
        "In-workspace Christmas gifts require migration 0012 to be applied.",
        503
      );
    }
    if (error || !inserted) {
      return jsonError("Unable to wrap your gift right now.", 400);
    }

    // Notify the other participant in this friendship workspace if connected
    const recipientUserId =
      access.ctx.role === "owner"
        ? access.ctx.partnerProfile?.id
        : access.ctx.ownerProfile.id;
    const senderName =
      access.ctx.role === "owner"
        ? access.ctx.ownerProfile.display_name
        : (access.ctx.partnerProfile?.display_name ?? "Your friend");

    if (recipientUserId) {
      await notifySpaceOwner({
        userId: recipientUserId,
        edition: "christmas",
        featureKey: "christmas_unboxing",
        title: `New Christmas gift from ${senderName}!`,
        body: parsed.data.unlock_at
          ? `"${inserted.recipient_label}" is waiting in your Christmas Unboxing.`
          : `"${inserted.recipient_label}" is ready to unwrap!`,
      });
    }

    const nowMs = Date.now();
    return jsonOk(
      {
        gift: {
          ...inserted,
          is_sender: true,
          is_unlocked: !inserted.unlock_at || Date.parse(inserted.unlock_at) <= nowMs,
          replies: [],
        },
        serverNow: new Date(nowMs).toISOString(),
      },
      201
    );
  } catch {
    return jsonError("Unable to create Christmas gift right now.", 503);
  }
}
