import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { hideToggleSchema } from "@/lib/safety/moderation";

const uuidSchema = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ stampId: string }> }
) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { stampId } = await context.params;
  if (!uuidSchema.safeParse(stampId).success) {
    return jsonError("Invalid stamp identifier.", 400);
  }

  const parsed = await parseJsonBody(request, hideToggleSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const { data: stamp, error } = await session.supabase
    .from("prediction_bingo_stamps")
    .update({ is_hidden: parsed.data.is_hidden })
    .eq("id", stampId)
    .eq("owner_id", session.user.id)
    .select(
      "id, board_id, owner_id, guest_alias, selected_indices, custom_prediction, is_hidden, created_at"
    )
    .maybeSingle();

  if (error || !stamp) {
    return jsonError("Bingo stamp not found.", 404);
  }

  return jsonOk({ stamp });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ stampId: string }> }
) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { stampId } = await context.params;
  if (!uuidSchema.safeParse(stampId).success) {
    return jsonError("Invalid stamp identifier.", 400);
  }

  const { data: deleted, error } = await session.supabase
    .from("prediction_bingo_stamps")
    .delete()
    .eq("id", stampId)
    .eq("owner_id", session.user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return jsonError("Unable to delete Bingo stamp.", 400);
  }
  if (!deleted) {
    return jsonError("Bingo stamp not found.", 404);
  }

  return jsonOk({ deleted: true });
}
