import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk } from "@/lib/http";
import { getOwnerSpace } from "@/lib/spaces";
import { ensureSpaceConnection } from "@/lib/christmas-features";

const uuidSchema = z.string().uuid();

export async function POST(
  _request: Request,
  context: { params: Promise<{ spaceId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { spaceId } = await context.params;
    if (!uuidSchema.safeParse(spaceId).success) {
      return jsonError("Invalid space identifier.", 400);
    }

    const space = await getOwnerSpace(
      session.supabase,
      session.user.id,
      spaceId
    );
    if (!space || space.edition !== "christmas") {
      return jsonError("Christmas space not found.", 404);
    }

    const connection = await ensureSpaceConnection(space.id, session.user.id);
    if (!connection) {
      return jsonError(
        "Unable to generate an invitation code right now. Please try again.",
        503
      );
    }

    return jsonOk({
      inviteCode: connection.invite_code,
      connected: Boolean(connection.partner_user_id),
    });
  } catch {
    return jsonError(
      "Unable to generate an invitation code right now.",
      503
    );
  }
}
