import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  getChristmasParticipantContext,
  isMissingMigration0007Error,
} from "@/lib/christmas-features";

const uuidSchema = z.string().uuid();
const awardRevealSchema = z
  .object({
    is_revealed: z.boolean(),
  })
  .strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ spaceId: string; awardId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { spaceId, awardId } = await context.params;
    if (
      !uuidSchema.safeParse(spaceId).success ||
      !uuidSchema.safeParse(awardId).success
    ) {
      return jsonError("Invalid identifier.", 400);
    }

    const access = await getChristmasParticipantContext(
      session.user.id,
      spaceId
    );
    if (!access.ok) {
      return jsonError(access.message, access.status);
    }

    const parsed = await parseJsonBody(request, awardRevealSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("friendship_awards")
      .select("id, sender_user_id, recipient_user_id")
      .eq("id", awardId)
      .eq("space_id", spaceId)
      .maybeSingle();

    if (!existing) {
      return jsonError("Friendship Award not found.", 404);
    }

    // Only the recipient (or the non-sender participant when recipient_user_id was null before joining) can reveal
    if (existing.sender_user_id === session.user.id) {
      return jsonError("Only the recipient can reveal this award.", 403);
    }

    const { data: award, error } = await admin
      .from("friendship_awards")
      .update({
        is_revealed: parsed.data.is_revealed,
        revealed_at: parsed.data.is_revealed ? new Date().toISOString() : null,
      })
      .eq("id", awardId)
      .eq("space_id", spaceId)
      .select("*")
      .maybeSingle();

    if (isMissingMigration0007Error(error)) {
      return jsonError(
        "Friendship Awards database tables require migration 0007.",
        503
      );
    }
    if (error || !award) {
      return jsonError("Unable to update award status.", 400);
    }

    return jsonOk({ award });
  } catch {
    return jsonError("Unable to update Friendship Award right now.", 503);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ spaceId: string; awardId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { spaceId, awardId } = await context.params;
    if (
      !uuidSchema.safeParse(spaceId).success ||
      !uuidSchema.safeParse(awardId).success
    ) {
      return jsonError("Invalid identifier.", 400);
    }

    const access = await getChristmasParticipantContext(
      session.user.id,
      spaceId
    );
    if (!access.ok) {
      return jsonError(access.message, access.status);
    }

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("friendship_awards")
      .select("id, sender_user_id")
      .eq("id", awardId)
      .eq("space_id", spaceId)
      .maybeSingle();

    if (!existing) {
      return jsonError("Friendship Award not found.", 404);
    }

    const canDelete =
      existing.sender_user_id === session.user.id ||
      access.ctx.role === "owner";

    if (!canDelete) {
      return jsonError("You cannot delete another friend's award.", 403);
    }

    const { error } = await admin
      .from("friendship_awards")
      .delete()
      .eq("id", awardId)
      .eq("space_id", spaceId);

    if (error) {
      return jsonError("Unable to delete Friendship Award.", 400);
    }

    return jsonOk({ deleted: true });
  } catch {
    return jsonError("Unable to delete Friendship Award right now.", 503);
  }
}
