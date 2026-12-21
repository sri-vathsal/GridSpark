import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateGuestRequest } from "@/lib/guest-guard";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { unboxingReplyCreateSchema } from "@/lib/safety/moderation";
import { notifySpaceOwner } from "@/lib/spaces";
import {
  isMissingMigration0007Error,
  resolveUnboxingLinkForGuest,
} from "@/lib/christmas-features";

export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  try {
    const { shareCode } = await context.params;
    const parsed = await parseJsonBody(request, unboxingReplyCreateSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: "guest:christmas:unboxing_reply",
      windowSeconds: 60,
      maxRequests: 5,
      expectedEdition: "christmas",
      requiredFeatureKey: "christmas_unboxing",
      passcode: parsed.data.passcode,
      requirePasscode: true,
      requireAcceptingResponses: true,
    });

    if (!guard.ok) {
      return guard.response;
    }

    const link = await resolveUnboxingLinkForGuest(
      guard.space.id,
      guard.space.owner_id,
      guard.space.share_code,
      parsed.data.link_token
    );

    if (!link) {
      return jsonError(
        "This Christmas Unboxing link is unavailable or expired.",
        404
      );
    }

    const admin = createSupabaseAdminClient();
    const { data: reply, error: replyErr } = await admin
      .from("unboxing_replies")
      .insert({
        unboxing_link_id: link.id,
        space_id: guard.space.id,
        owner_id: guard.space.owner_id,
        edition: "christmas",
        sender_alias: parsed.data.sender_alias,
        reply_message: parsed.data.reply_message,
      })
      .select("id, sender_alias, created_at")
      .maybeSingle();

    if (isMissingMigration0007Error(replyErr)) {
      return jsonError(
        "Christmas Unboxing replies require migration 0007.",
        503
      );
    }
    if (replyErr || !reply) {
      return jsonError("Unable to send your Christmas reply right now.", 400);
    }

    const nowIso = new Date().toISOString();
    await admin
      .from("unboxing_links")
      .update({
        status: "replied",
        first_opened_at: link.first_opened_at ?? nowIso,
        last_opened_at: nowIso,
        replied_at: nowIso,
      })
      .eq("id", link.id)
      .eq("space_id", guard.space.id);

    await notifySpaceOwner({
      userId: guard.space.owner_id,
      edition: "christmas",
      featureKey: "christmas_unboxing",
      title: "New Christmas Unboxing reply!",
      body: `${parsed.data.sender_alias} replied to "${link.recipient_label}".`,
    });

    return jsonOk(
      {
        ok: true,
        receipt: {
          id: reply.id,
          sender_alias: reply.sender_alias,
          created_at: reply.created_at,
        },
      },
      201
    );
  } catch {
    return jsonError(
      "Unable to send your Christmas reply right now.",
      503
    );
  }
}
