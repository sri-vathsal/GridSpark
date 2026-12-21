import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";

const uuidSchema = z.string().uuid();
const markReadSchema = z.object({ is_read: z.boolean() }).strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ notificationId: string }> }
) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { notificationId } = await context.params;
  if (!uuidSchema.safeParse(notificationId).success) {
    return jsonError("Invalid notification identifier.", 400);
  }

  const parsed = await parseJsonBody(request, markReadSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const { data: notification, error } = await session.supabase
    .from("notifications")
    .update({ is_read: parsed.data.is_read })
    .eq("id", notificationId)
    .eq("user_id", session.user.id)
    .select("id, user_id, edition, feature_key, title, body, is_read, created_at")
    .maybeSingle();

  if (error || !notification) {
    return jsonError("Notification not found.", 404);
  }

  return jsonOk({ notification });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ notificationId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { notificationId } = await context.params;
    if (!uuidSchema.safeParse(notificationId).success) {
      return jsonError("Invalid notification identifier.", 400);
    }

    const { data: deleted, error } = await session.supabase
      .from("notifications")
      .delete()
      .eq("id", notificationId)
      .eq("user_id", session.user.id)
      .select("id")
      .maybeSingle();

    if (error) {
      return jsonError("Unable to delete notification.", 400);
    }
    if (!deleted) {
      return jsonError("Notification not found.", 404);
    }

    return jsonOk({ deleted: true });
  } catch {
    return jsonError("Unable to delete notification right now.", 503);
  }
}
