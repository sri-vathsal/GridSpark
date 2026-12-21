import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { shareCodeSchema } from "@/lib/safety/moderation";
import { acceptPersonalInvite } from "@/lib/friendships";

const acceptInviteSchema = z
  .object({
    invite_code: shareCodeSchema,
  })
  .strict();

export async function POST(request: Request) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const parsed = await parseJsonBody(request, acceptInviteSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const result = await acceptPersonalInvite(
      session.user.id,
      parsed.data.invite_code
    );
    if (!result.ok) {
      return jsonError(result.message, result.status);
    }

    return jsonOk({
      accepted: true,
      friendshipId: result.friendshipId,
      alreadyFriends: result.alreadyFriends,
    });
  } catch {
    return jsonError("Unable to accept invitation right now.", 503);
  }
}
