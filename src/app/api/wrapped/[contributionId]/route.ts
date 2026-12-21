import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { hideToggleSchema } from "@/lib/safety/moderation";

const uuidSchema = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ contributionId: string }> }
) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { contributionId } = await context.params;
  if (!uuidSchema.safeParse(contributionId).success) {
    return jsonError("Invalid contribution identifier.", 400);
  }

  const parsed = await parseJsonBody(request, hideToggleSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const { data: contribution, error } = await session.supabase
    .from("wrapped_contributions")
    .update({ is_hidden: parsed.data.is_hidden })
    .eq("id", contributionId)
    .eq("owner_id", session.user.id)
    .select(
      "id, space_id, owner_id, edition, contributor_alias, core_memory, one_word, song_or_vibe, is_hidden, created_at"
    )
    .maybeSingle();

  if (error || !contribution) {
    return jsonError("Wrapped contribution not found.", 404);
  }

  return jsonOk({ contribution });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ contributionId: string }> }
) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { contributionId } = await context.params;
  if (!uuidSchema.safeParse(contributionId).success) {
    return jsonError("Invalid contribution identifier.", 400);
  }

  const { data: deleted, error } = await session.supabase
    .from("wrapped_contributions")
    .delete()
    .eq("id", contributionId)
    .eq("owner_id", session.user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return jsonError("Unable to delete Wrapped contribution.", 400);
  }
  if (!deleted) {
    return jsonError("Wrapped contribution not found.", 404);
  }

  return jsonOk({ deleted: true });
}
