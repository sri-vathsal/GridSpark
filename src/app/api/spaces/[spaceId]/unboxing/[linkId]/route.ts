import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { unboxingLinkCreateSchema } from "@/lib/safety/moderation";

const uuidSchema = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ spaceId: string; linkId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { spaceId, linkId } = await context.params;
    if (
      !uuidSchema.safeParse(spaceId).success ||
      !uuidSchema.safeParse(linkId).success
    ) {
      return jsonError("Invalid identifier.", 400);
    }

    const parsed = await parseJsonBody(request, unboxingLinkCreateSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const { data: link, error } = await session.supabase
      .from("unboxing_links")
      .update({ recipient_label: parsed.data.recipient_label })
      .eq("id", linkId)
      .eq("space_id", spaceId)
      .eq("owner_id", session.user.id)
      .select("*")
      .maybeSingle();

    if (error || !link) {
      return jsonError("Unboxing link not found.", 404);
    }

    return jsonOk({ link });
  } catch {
    return jsonError("Unable to update Unboxing link right now.", 503);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ spaceId: string; linkId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { spaceId, linkId } = await context.params;
    if (
      !uuidSchema.safeParse(spaceId).success ||
      !uuidSchema.safeParse(linkId).success
    ) {
      return jsonError("Invalid identifier.", 400);
    }

    const { data: existing } = await session.supabase
      .from("unboxing_links")
      .select("id, is_default")
      .eq("id", linkId)
      .eq("space_id", spaceId)
      .eq("owner_id", session.user.id)
      .maybeSingle();

    if (!existing) {
      return jsonError("Unboxing link not found.", 404);
    }
    if (existing.is_default) {
      return jsonError(
        "The primary Christmas Surprise link cannot be deleted.",
        400
      );
    }

    const { error } = await session.supabase
      .from("unboxing_links")
      .delete()
      .eq("id", linkId)
      .eq("space_id", spaceId)
      .eq("owner_id", session.user.id);

    if (error) {
      return jsonError("Unable to delete Unboxing link.", 400);
    }

    return jsonOk({ deleted: true });
  } catch {
    return jsonError("Unable to delete Unboxing link right now.", 503);
  }
}
