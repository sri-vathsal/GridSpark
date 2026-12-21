import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk } from "@/lib/http";

export async function GET(request: Request) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { searchParams } = new URL(request.url);
  const rawLimit = Number.parseInt(searchParams.get("limit") ?? "20", 10);
  const rawOffset = Number.parseInt(searchParams.get("offset") ?? "0", 10);

  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(rawLimit, 1), 50)
    : 20;
  const offset = Number.isFinite(rawOffset) ? Math.max(rawOffset, 0) : 0;

  const [listRes, unreadRes] = await Promise.all([
    session.supabase
      .from("notifications")
      .select("id, user_id, edition, feature_key, title, body, is_read, created_at", {
        count: "exact",
      })
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1),
    session.supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", session.user.id)
      .eq("is_read", false),
  ]);

  if (listRes.error) {
    return jsonError("Unable to load notifications.", 500);
  }

  const totalCount = listRes.count ?? 0;
  const unreadCount = unreadRes.count ?? 0;

  return jsonOk({
    notifications: listRes.data ?? [],
    unreadCount,
    totalCount,
    hasMore: offset + (listRes.data?.length ?? 0) < totalCount,
  });
}

export async function PATCH() {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { error } = await session.supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", session.user.id)
      .eq("is_read", false);

    if (error) {
      return jsonError("Unable to mark notifications as read.", 400);
    }

    return jsonOk({ markedAllRead: true, unreadCount: 0 });
  } catch {
    return jsonError("Unable to update notifications right now.", 503);
  }
}

export async function DELETE() {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { data: deletedRows, error } = await session.supabase
      .from("notifications")
      .delete()
      .eq("user_id", session.user.id)
      .select("id");

    if (error) {
      return jsonError("Unable to clear notifications.", 400);
    }

    return jsonOk({
      cleared: true,
      deletedCount: deletedRows?.length ?? 0,
      unreadCount: 0,
    });
  } catch {
    return jsonError("Unable to clear notifications right now.", 503);
  }
}
