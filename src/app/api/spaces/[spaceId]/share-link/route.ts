import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk } from "@/lib/http";
import { generateShareCode } from "@/lib/passcode";
import { getOwnerSpace } from "@/lib/spaces";

const uuidSchema = z.string().uuid();

/**
 * Revokes the current public guest share link and generates a brand-new unguessable
 * share_code for an owner-controlled workspace. Strictly owner-only.
 */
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
    if (!space) {
      return jsonError("Space not found.", 404);
    }

    for (let attempt = 0; attempt < 5; attempt++) {
      const nextCode = generateShareCode();
      if (nextCode === space.share_code) continue;

      const { data: updated, error } = await session.supabase
        .from("user_spaces")
        .update({ share_code: nextCode })
        .eq("id", spaceId)
        .eq("owner_id", session.user.id)
        .select("share_code")
        .maybeSingle();

      if (updated?.share_code) {
        return jsonOk({ share_code: updated.share_code });
      }
      if (error?.code === "23505") {
        continue;
      }
      return jsonError("Unable to regenerate sharing link right now.", 400);
    }

    return jsonError(
      "Could not allocate a unique sharing link. Please try again.",
      503
    );
  } catch {
    return jsonError("Unable to regenerate sharing link right now.", 503);
  }
}
