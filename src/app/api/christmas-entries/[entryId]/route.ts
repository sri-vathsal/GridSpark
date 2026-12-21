import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { christmasEntryOwnerUpdateSchema } from "@/lib/safety/moderation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getChristmasParticipantContext } from "@/lib/christmas-features";

const uuidSchema = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ entryId: string }> }
) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { entryId } = await context.params;
  if (!uuidSchema.safeParse(entryId).success) {
    return jsonError("Invalid entry identifier.", 400);
  }

  const parsed = await parseJsonBody(request, christmasEntryOwnerUpdateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  if (Object.keys(parsed.data).length === 0) {
    return jsonError("No update fields provided.", 400);
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("christmas_entries")
    .select("id, space_id, owner_id, sender_user_id")
    .eq("id", entryId)
    .maybeSingle();

  if (!existing) {
    return jsonError("Christmas entry not found.", 404);
  }

  const access = await getChristmasParticipantContext(
    session.user.id,
    existing.space_id
  );
  if (!access.ok) {
    return jsonError("Christmas entry not found.", 404);
  }

  const isOwner = existing.owner_id === session.user.id;
  // Partners may ONLY mark a note as opened (is_opened: true) — never hide, unopen, or edit.
  const safePatch = isOwner
    ? parsed.data
    : parsed.data.is_opened === true && Object.keys(parsed.data).length === 1
      ? { is_opened: true }
      : null;

  if (!safePatch || Object.keys(safePatch).length === 0) {
    return jsonError("Only the workspace owner can edit notes.", 403);
  }

  const { data: entry, error } = await admin
    .from("christmas_entries")
    .update(safePatch)
    .eq("id", entryId)
    .eq("space_id", existing.space_id)
    .select(
      "id, space_id, owner_id, edition, feature_key, sender_user_id, sender_alias, is_anonymous, message, payload, owner_guess, is_opened, is_hidden, created_at"
    )
    .maybeSingle();

  if (error || !entry) {
    return jsonError("Christmas entry not found.", 404);
  }

  return jsonOk({ entry });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ entryId: string }> }
) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { entryId } = await context.params;
  if (!uuidSchema.safeParse(entryId).success) {
    return jsonError("Invalid entry identifier.", 400);
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("christmas_entries")
    .select("id, space_id, owner_id, sender_user_id")
    .eq("id", entryId)
    .maybeSingle();

  if (!existing) {
    return jsonError("Christmas entry not found.", 404);
  }

  const access = await getChristmasParticipantContext(
    session.user.id,
    existing.space_id
  );
  if (!access.ok) {
    return jsonError("Christmas entry not found.", 404);
  }

  if (existing.owner_id !== session.user.id) {
    return jsonError("Only the workspace owner can delete notes.", 403);
  }

  const { data: deleted, error } = await admin
    .from("christmas_entries")
    .delete()
    .eq("id", entryId)
    .eq("space_id", existing.space_id)
    .select("id")
    .maybeSingle();

  if (error) {
    return jsonError("Unable to delete entry.", 400);
  }
  if (!deleted) {
    return jsonError("Christmas entry not found.", 404);
  }

  return jsonOk({ deleted: true });
}
