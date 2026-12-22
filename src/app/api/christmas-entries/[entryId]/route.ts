import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { christmasEntryOwnerUpdateSchema } from "@/lib/safety/moderation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getChristmasParticipantContext } from "@/lib/christmas-features";
import { recordRecipientUnsaidOpen } from "@/lib/recipient-state";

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
  const isAuthor = existing.sender_user_id
    ? existing.sender_user_id === session.user.id
    : isOwner;

  // Strict per-message ownership:
  // - Author can update their own note metadata (is_opened, is_hidden, owner_guess).
  // - Non-author participant may mark a note opened ({ is_opened: true }).
  // - Workspace owner may toggle is_hidden for safety moderation on received notes.
  // - Neither participant can overwrite the other's message text or edit unauthorized fields.
  const keys = Object.keys(parsed.data);
  let safePatch: Partial<typeof parsed.data> | null = null;
  if (isAuthor) {
    safePatch = parsed.data;
  } else if (keys.length === 1 && parsed.data.is_opened === true) {
    safePatch = { is_opened: true };
  } else if (isOwner && keys.length === 1 && typeof parsed.data.is_hidden === "boolean") {
    safePatch = { is_hidden: parsed.data.is_hidden };
  }

  if (!safePatch || Object.keys(safePatch).length === 0) {
    return jsonError("You can only edit your own messages.", 403);
  }

  // When a non-author marks a note as opened, record it STRICTLY for THIS recipient
  // (never mutate the global christmas_entries.is_opened flag for other accounts!).
  if (!isAuthor && keys.length === 1 && parsed.data.is_opened === true) {
    await recordRecipientUnsaidOpen({
      spaceId: existing.space_id,
      entryId,
      recipientUserId: session.user.id,
    });
    const { data: fullEntry } = await admin
      .from("christmas_entries")
      .select(
        "id, space_id, owner_id, edition, feature_key, sender_user_id, sender_alias, is_anonymous, message, payload, owner_guess, is_hidden, created_at"
      )
      .eq("id", entryId)
      .eq("space_id", existing.space_id)
      .maybeSingle();

    if (!fullEntry) {
      return jsonError("Christmas entry not found.", 404);
    }
    return jsonOk({ entry: { ...fullEntry, is_opened: true } });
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

  const isOwner = existing.owner_id === session.user.id;
  const isAuthor = existing.sender_user_id
    ? existing.sender_user_id === session.user.id
    : isOwner;

  if (!isAuthor) {
    return jsonError("You can only delete your own messages.", 403);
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
