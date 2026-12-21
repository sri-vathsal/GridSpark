import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk } from "@/lib/http";
import {
  getFriendshipWorkspaceContext,
  removeFriendship,
} from "@/lib/friendships";

const uuidSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ friendshipId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { friendshipId } = await context.params;
    if (!uuidSchema.safeParse(friendshipId).success) {
      return jsonError("Invalid friendship identifier.", 400);
    }

    const result = await getFriendshipWorkspaceContext(
      session.user.id,
      friendshipId
    );
    if (!result.ok) {
      return jsonError(result.message, result.status);
    }

    return jsonOk({ workspace: result.context });
  } catch {
    return jsonError("Unable to load friendship workspace right now.", 503);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ friendshipId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { friendshipId } = await context.params;
    if (!uuidSchema.safeParse(friendshipId).success) {
      return jsonError("Invalid friendship identifier.", 400);
    }

    const result = await removeFriendship(session.user.id, friendshipId);
    if (!result.ok) {
      return jsonError(result.message, result.status);
    }

    return jsonOk({ removed: true });
  } catch {
    return jsonError("Unable to remove friend right now.", 503);
  }
}
