import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { hideToggleSchema } from "@/lib/safety/moderation";

const uuidSchema = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { attemptId } = await context.params;
  if (!uuidSchema.safeParse(attemptId).success) {
    return jsonError("Invalid attempt identifier.", 400);
  }

  const parsed = await parseJsonBody(request, hideToggleSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const { data: attempt, error } = await session.supabase
    .from("bestie_attempts")
    .update({ is_hidden: parsed.data.is_hidden })
    .eq("id", attemptId)
    .eq("owner_id", session.user.id)
    .select(
      "id, quiz_id, owner_id, guest_name, answers, score, total_questions, is_hidden, created_at"
    )
    .maybeSingle();

  if (error || !attempt) {
    return jsonError("Bestie Check attempt not found.", 404);
  }

  return jsonOk({ attempt });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { attemptId } = await context.params;
  if (!uuidSchema.safeParse(attemptId).success) {
    return jsonError("Invalid attempt identifier.", 400);
  }

  const { data: deleted, error } = await session.supabase
    .from("bestie_attempts")
    .delete()
    .eq("id", attemptId)
    .eq("owner_id", session.user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return jsonError("Unable to delete attempt.", 400);
  }
  if (!deleted) {
    return jsonError("Bestie Check attempt not found.", 404);
  }

  return jsonOk({ deleted: true });
}
