import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { resolutionUpdateSchema } from "@/lib/safety/moderation";

const uuidSchema = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ resolutionId: string }> }
) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { resolutionId } = await context.params;
  if (!uuidSchema.safeParse(resolutionId).success) {
    return jsonError("Invalid resolution identifier.", 400);
  }

  const parsed = await parseJsonBody(request, resolutionUpdateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  if (Object.keys(parsed.data).length === 0) {
    return jsonError("No resolution fields provided.", 400);
  }

  const { data: resolution, error } = await session.supabase
    .from("resolutions")
    .update(parsed.data)
    .eq("id", resolutionId)
    .eq("owner_id", session.user.id)
    .select(
      "id, space_id, owner_id, edition, title, category, is_completed, is_private, sort_order, created_at, updated_at"
    )
    .maybeSingle();

  if (error || !resolution) {
    return jsonError("Resolution not found.", 404);
  }

  return jsonOk({ resolution });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ resolutionId: string }> }
) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { resolutionId } = await context.params;
  if (!uuidSchema.safeParse(resolutionId).success) {
    return jsonError("Invalid resolution identifier.", 400);
  }

  const { data: deleted, error } = await session.supabase
    .from("resolutions")
    .delete()
    .eq("id", resolutionId)
    .eq("owner_id", session.user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return jsonError("Unable to delete resolution.", 400);
  }
  if (!deleted) {
    return jsonError("Resolution not found.", 404);
  }

  return jsonOk({ deleted: true });
}
