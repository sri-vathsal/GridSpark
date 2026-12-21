import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { friendshipJoinSchema } from "@/lib/safety/moderation";
import { claimSpaceFriendshipInvite } from "@/lib/christmas-features";

export async function POST(request: Request) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const parsed = await parseJsonBody(request, friendshipJoinSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const result = await claimSpaceFriendshipInvite(
      session.user.id,
      parsed.data.invite_code
    );

    if (!result.ok) {
      return jsonError(result.message, result.status);
    }

    return jsonOk({
      joined: true,
      spaceId: result.spaceId,
      alreadyJoined: result.alreadyJoined,
    });
  } catch {
    return jsonError(
      "Unable to join shared friendship space right now.",
      503
    );
  }
}
