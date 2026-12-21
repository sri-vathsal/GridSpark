import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { friendshipTreeItemUpdateSchema } from "@/lib/safety/moderation";
import {
  getChristmasParticipantContext,
  isMissingMigration0007Error,
} from "@/lib/christmas-features";

const uuidSchema = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ spaceId: string; itemId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { spaceId, itemId } = await context.params;
    if (
      !uuidSchema.safeParse(spaceId).success ||
      !uuidSchema.safeParse(itemId).success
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

    const parsed = await parseJsonBody(request, friendshipTreeItemUpdateSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const { version, ...patchFields } = parsed.data;
    if (Object.keys(patchFields).length === 0) {
      return jsonError("No fields provided to update.", 400);
    }

    const admin = createSupabaseAdminClient();
    const { data: updated, error } = await admin
      .from("friendship_tree_items")
      .update(patchFields)
      .eq("id", itemId)
      .eq("space_id", spaceId)
      .eq("version", version)
      .select("*")
      .maybeSingle();

    if (isMissingMigration0007Error(error)) {
      return jsonError(
        "Shared Friendship Tree database tables require migration 0007.",
        503
      );
    }

    if (error) {
      return jsonError("Unable to update Friendship Tree item.", 400);
    }

    if (!updated) {
      const { data: stillExists } = await admin
        .from("friendship_tree_items")
        .select("id, version")
        .eq("id", itemId)
        .eq("space_id", spaceId)
        .maybeSingle();

      if (stillExists) {
        return jsonError(
          "Your friend updated this tree item just before you. Refreshing the latest version to prevent overwriting.",
          409
        );
      }
      return jsonError("Friendship Tree item not found.", 404);
    }

    return jsonOk({ item: updated });
  } catch {
    return jsonError("Unable to update Friendship Tree item right now.", 503);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ spaceId: string; itemId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { spaceId, itemId } = await context.params;
    if (
      !uuidSchema.safeParse(spaceId).success ||
      !uuidSchema.safeParse(itemId).success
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
    const { data: deleted, error } = await admin
      .from("friendship_tree_items")
      .delete()
      .eq("id", itemId)
      .eq("space_id", spaceId)
      .select("id")
      .maybeSingle();

    if (isMissingMigration0007Error(error)) {
      return jsonError(
        "Shared Friendship Tree database tables require migration 0007.",
        503
      );
    }
    if (error) {
      return jsonError("Unable to delete Friendship Tree item.", 400);
    }
    if (!deleted) {
      return jsonError("Friendship Tree item not found.", 404);
    }

    return jsonOk({ deleted: true });
  } catch {
    return jsonError("Unable to delete Friendship Tree item right now.", 503);
  }
}
