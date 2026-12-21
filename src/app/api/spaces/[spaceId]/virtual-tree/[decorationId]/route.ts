import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { virtualTreeDecorationUpdateSchema } from "@/lib/safety/moderation";
import {
  getChristmasParticipantContext,
  isMissingMigration0007Error,
} from "@/lib/christmas-features";

const uuidSchema = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ spaceId: string; decorationId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { spaceId, decorationId } = await context.params;
    if (
      !uuidSchema.safeParse(spaceId).success ||
      !uuidSchema.safeParse(decorationId).success
    ) {
      return jsonError("Invalid identifier.", 400);
    }

    const access = await getChristmasParticipantContext(
      session.user.id,
      spaceId
    );
    if (!access.ok) {
      return jsonError(access.message, access.status);
    }

    const parsed = await parseJsonBody(
      request,
      virtualTreeDecorationUpdateSchema
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const { version, pos_x, pos_y, ...rest } = parsed.data;
    const patchFields = {
      ...rest,
      ...(pos_x !== undefined ? { pos_x: Number(pos_x.toFixed(2)) } : {}),
      ...(pos_y !== undefined ? { pos_y: Number(pos_y.toFixed(2)) } : {}),
    };
    if (Object.keys(patchFields).length === 0) {
      return jsonError("No decoration fields provided.", 400);
    }

    const admin = createSupabaseAdminClient();
    const { data: existing, error: findErr } = await admin
      .from("virtual_tree_decorations")
      .select("id, author_user_id, version")
      .eq("id", decorationId)
      .eq("space_id", spaceId)
      .maybeSingle();

    if (isMissingMigration0007Error(findErr)) {
      return jsonError(
        "Our Virtual Christmas Tree requires migration 0008.",
        503
      );
    }
    if (!existing) {
      return jsonError("Decoration not found.", 404);
    }
    if (existing.author_user_id !== session.user.id) {
      return jsonError("You can only edit decorations you added.", 403);
    }
    if (existing.version !== version) {
      return jsonError(
        "This decoration was updated elsewhere. Refreshing latest version.",
        409
      );
    }

    const { data: decoration, error } = await admin
      .from("virtual_tree_decorations")
      .update(patchFields)
      .eq("id", decorationId)
      .eq("space_id", spaceId)
      .eq("author_user_id", session.user.id)
      .eq("version", version)
      .select("*")
      .maybeSingle();

    if (error) {
      return jsonError("Unable to update decoration.", 400);
    }
    if (!decoration) {
      return jsonError(
        "Concurrent update detected. Please refresh and try again.",
        409
      );
    }

    return jsonOk({ decoration });
  } catch {
    return jsonError("Unable to update decoration right now.", 503);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ spaceId: string; decorationId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { spaceId, decorationId } = await context.params;
    if (
      !uuidSchema.safeParse(spaceId).success ||
      !uuidSchema.safeParse(decorationId).success
    ) {
      return jsonError("Invalid identifier.", 400);
    }

    const access = await getChristmasParticipantContext(
      session.user.id,
      spaceId
    );
    if (!access.ok) {
      return jsonError(access.message, access.status);
    }

    const admin = createSupabaseAdminClient();
    const { data: existing, error: findErr } = await admin
      .from("virtual_tree_decorations")
      .select("id, author_user_id")
      .eq("id", decorationId)
      .eq("space_id", spaceId)
      .maybeSingle();

    if (isMissingMigration0007Error(findErr)) {
      return jsonError(
        "Our Virtual Christmas Tree requires migration 0008.",
        503
      );
    }
    if (!existing) {
      return jsonError("Decoration not found.", 404);
    }
    if (existing.author_user_id !== session.user.id) {
      return jsonError("You can only remove decorations you added.", 403);
    }

    const { data: deleted, error } = await admin
      .from("virtual_tree_decorations")
      .delete()
      .eq("id", decorationId)
      .eq("space_id", spaceId)
      .eq("author_user_id", session.user.id)
      .select("id")
      .maybeSingle();

    if (error || !deleted) {
      return jsonError("Unable to remove decoration.", 400);
    }

    return jsonOk({ deleted: true });
  } catch {
    return jsonError("Unable to remove decoration right now.", 503);
  }
}
