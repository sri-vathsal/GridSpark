import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { containsBlockedContent, sanitizeUserText } from "@/lib/safety/moderation";
import { getChristmasParticipantContext } from "@/lib/christmas-features";
import { getRecipientUnsaidStatesMap } from "@/lib/recipient-state";
import { notifySpaceOwner } from "@/lib/spaces";

const uuidSchema = z.string().uuid();

const createUnsaidNoteSchema = z
  .object({
    message: z
      .string()
      .transform((v) => sanitizeUserText(v))
      .refine((v) => v.length >= 2 && v.length <= 1200, {
        message: "Message must be between 2 and 1200 characters.",
      })
      .refine((v) => !containsBlockedContent(v), {
        message: "Message contains unsafe language.",
      }),
    tag: z
      .string()
      .transform((v) => sanitizeUserText(v))
      .refine((v) => v.length <= 32, {
        message: "Tag must be 32 characters or fewer.",
      })
      .optional(),
  })
  .strict();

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
    const { data, error } = await admin
      .from("christmas_entries")
      .select(
        "id, space_id, owner_id, edition, feature_key, sender_user_id, sender_alias, is_anonymous, message, payload, owner_guess, is_opened, is_hidden, created_at"
      )
      .eq("space_id", access.ctx.space.id)
      .eq("feature_key", "unsaid_chapter")
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      return jsonError("Unable to load Unsaid Chapter messages.", 500);
    }

    const rows = data ?? [];
    if (access.ctx.role !== "owner") {
      const stateMap = await getRecipientUnsaidStatesMap(
        access.ctx.space.id,
        session.user.id
      );
      const scoped = rows.map((entry) => ({
        ...entry,
        is_opened:
          entry.sender_user_id === session.user.id
            ? Boolean(entry.is_opened)
            : Boolean(stateMap.get(entry.id)?.is_opened),
      }));
      return jsonOk({ entries: scoped });
    }

    return jsonOk({ entries: rows });
  } catch {
    return jsonError("Unable to load Unsaid Chapter messages right now.", 503);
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

    // Option B: both the workspace owner and the authenticated accepted friend
    // may send private notes inside this shared Christmas workspace.
    // Public unauthenticated /p/[shareCode] visitors remain strictly read-only (403).
    const parsed = await parseJsonBody(request, createUnsaidNoteSchema);
    if (!parsed.ok) return parsed.response;

    const isOwner = access.ctx.role === "owner";
    const senderName = isOwner
      ? access.ctx.ownerProfile.display_name
      : (access.ctx.partnerProfile?.display_name ?? "Your friend");
    const recipientUserId = isOwner
      ? (access.ctx.partnerProfile?.id ?? null)
      : access.ctx.ownerProfile.id;
    const recipientName = isOwner
      ? (access.ctx.partnerProfile?.display_name ?? "Your friend")
      : access.ctx.ownerProfile.display_name;

    const payload: Record<string, string> = {
      recipient_name: recipientName,
    };
    if (recipientUserId) {
      payload.recipient_user_id = recipientUserId;
    }
    if (parsed.data.tag && parsed.data.tag.length > 0) {
      payload.tag = parsed.data.tag;
    }

    const admin = createSupabaseAdminClient();
    const { data: entry, error } = await admin
      .from("christmas_entries")
      .insert({
        space_id: access.ctx.space.id,
        owner_id: access.ctx.space.owner_id,
        edition: "christmas",
        feature_key: "unsaid_chapter",
        sender_user_id: session.user.id,
        sender_alias: senderName.slice(0, 40),
        is_anonymous: false,
        message: parsed.data.message,
        payload,
        is_opened: false,
        is_hidden: false,
      })
      .select(
        "id, space_id, owner_id, edition, feature_key, sender_user_id, sender_alias, is_anonymous, message, payload, owner_guess, is_opened, is_hidden, created_at"
      )
      .maybeSingle();

    if (error || !entry) {
      return jsonError("Unable to send your message right now.", 400);
    }

    if (recipientUserId) {
      await notifySpaceOwner({
        userId: recipientUserId,
        edition: "christmas",
        featureKey: "unsaid_chapter",
        title: `New Unsaid Chapter note from ${senderName}`,
        body: "A personal Christmas message is waiting for you in your shared workspace.",
      });
    }

    return jsonOk({ entry }, 201);
  } catch {
    return jsonError("Unable to send your message right now.", 503);
  }
}
