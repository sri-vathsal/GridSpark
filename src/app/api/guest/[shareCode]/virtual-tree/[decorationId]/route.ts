import { cookies } from "next/headers";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { validateGuestRequest } from "@/lib/guest-guard";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { virtualTreeDecorationUpdateSchema } from "@/lib/safety/moderation";

const uuidSchema = z.string().uuid();
const GUEST_DEC_COOKIE = "gs_guest_decs";

async function canGuestModifyDecoration(
  spaceOwnerId: string,
  decorationId: string,
  authorUserId: string | null
): Promise<boolean> {
  // Owner's decorations are ALWAYS protected from guest modification/deletion
  if (authorUserId === spaceOwnerId) {
    return false;
  }
  if (authorUserId !== null) {
    const supabase = await createSupabaseServerClient();
    const userId = supabase ? (await supabase.auth.getUser()).data.user?.id : null;
    return Boolean(userId && userId === authorUserId);
  }
  const jar = await cookies();
  const ownedIds = (jar.get(GUEST_DEC_COOKIE)?.value ?? "")
    .split(",")
    .filter(Boolean);
  return ownedIds.includes(decorationId);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ shareCode: string; decorationId: string }> }
) {
  try {
    const { shareCode, decorationId } = await context.params;
    if (!uuidSchema.safeParse(decorationId).success) {
      return jsonError("Invalid decoration identifier.", 400);
    }

    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: "guest:tree:edit",
      windowSeconds: 60,
      maxRequests: 30,
      expectedEdition: "christmas",
      requirePasscode: false,
      requireAcceptingResponses: false,
    });
    if (!guard.ok) return guard.response;

    const parsed = await parseJsonBody(
      request,
      virtualTreeDecorationUpdateSchema
    );
    if (!parsed.ok) return parsed.response;

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("virtual_tree_decorations")
      .select("id, author_user_id, version")
      .eq("id", decorationId)
      .eq("space_id", guard.space.id)
      .maybeSingle();

    if (!existing) {
      return jsonError("Decoration not found.", 404);
    }

    const allowed = await canGuestModifyDecoration(
      guard.space.owner_id,
      existing.id,
      existing.author_user_id
    );
    if (!allowed) {
      return jsonError("You can only edit decorations you added.", 403);
    }
    if (existing.version !== parsed.data.version) {
      return jsonError(
        "This decoration was updated elsewhere. Refresh to load the latest version.",
        409
      );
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

    const { data: updated, error } = await admin
      .from("virtual_tree_decorations")
      .update(patchFields)
      .eq("id", decorationId)
      .eq("space_id", guard.space.id)
      .eq("version", version)
      .select("*")
      .maybeSingle();

    if (error || !updated) {
      return jsonError("Unable to update decoration right now.", 400);
    }

    return jsonOk({
      decoration: {
        ...updated,
        author_user_id:
          updated.author_user_id === guard.space.owner_id ? "owner" : null,
      },
    });
  } catch {
    return jsonError("Unable to update decoration right now.", 503);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ shareCode: string; decorationId: string }> }
) {
  try {
    const { shareCode, decorationId } = await context.params;
    if (!uuidSchema.safeParse(decorationId).success) {
      return jsonError("Invalid decoration identifier.", 400);
    }

    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: "guest:tree:delete",
      windowSeconds: 60,
      maxRequests: 25,
      expectedEdition: "christmas",
      requirePasscode: false,
      requireAcceptingResponses: false,
    });
    if (!guard.ok) return guard.response;

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("virtual_tree_decorations")
      .select("id, author_user_id")
      .eq("id", decorationId)
      .eq("space_id", guard.space.id)
      .maybeSingle();

    if (!existing) {
      return jsonError("Decoration not found.", 404);
    }

    const allowed = await canGuestModifyDecoration(
      guard.space.owner_id,
      existing.id,
      existing.author_user_id
    );
    if (!allowed) {
      return jsonError("You can only delete decorations you added.", 403);
    }

    const { error } = await admin
      .from("virtual_tree_decorations")
      .delete()
      .eq("id", decorationId)
      .eq("space_id", guard.space.id);

    if (error) {
      return jsonError("Unable to delete decoration right now.", 400);
    }

    return jsonOk({ deleted: true });
  } catch {
    return jsonError("Unable to delete decoration right now.", 503);
  }
}
