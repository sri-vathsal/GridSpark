import { cookies } from "next/headers";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { validateGuestRequest } from "@/lib/guest-guard";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";

const uuidSchema = z.string().uuid();
const GUEST_AWARDS_COOKIE = "gs_guest_awards";
const revealSchema = z.object({ is_revealed: z.literal(true) }).strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ shareCode: string; awardId: string }> }
) {
  try {
    const { shareCode, awardId } = await context.params;
    if (!uuidSchema.safeParse(awardId).success) {
      return jsonError("Invalid award identifier.", 400);
    }

    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: "guest:awards:reveal",
      windowSeconds: 60,
      maxRequests: 30,
      expectedEdition: "christmas",
      requiredFeatureKey: "friendship_awards",
      requirePasscode: false,
      requireAcceptingResponses: false,
    });
    if (!guard.ok) return guard.response;

    const parsed = await parseJsonBody(request, revealSchema);
    if (!parsed.ok) return parsed.response;

    const admin = createSupabaseAdminClient();
    const { data: award, error } = await admin
      .from("friendship_awards")
      .update({ is_revealed: true, revealed_at: new Date().toISOString() })
      .eq("id", awardId)
      .eq("space_id", guard.space.id)
      .select("*")
      .maybeSingle();

    if (error || !award) {
      return jsonError("Friendship Award not found.", 404);
    }

    return jsonOk({
      award: {
        ...award,
        owner_id: "",
        sender_user_id:
          award.sender_user_id === guard.space.owner_id ? "owner" : null,
      },
    });
  } catch {
    return jsonError("Unable to reveal award right now.", 503);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ shareCode: string; awardId: string }> }
) {
  try {
    const { shareCode, awardId } = await context.params;
    if (!uuidSchema.safeParse(awardId).success) {
      return jsonError("Invalid award identifier.", 400);
    }

    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: "guest:awards:delete",
      windowSeconds: 60,
      maxRequests: 20,
      expectedEdition: "christmas",
      requiredFeatureKey: "friendship_awards",
      requirePasscode: false,
      requireAcceptingResponses: false,
    });
    if (!guard.ok) return guard.response;

    const admin = createSupabaseAdminClient();
    const { data: existing } = await admin
      .from("friendship_awards")
      .select("id, sender_user_id")
      .eq("id", awardId)
      .eq("space_id", guard.space.id)
      .maybeSingle();

    if (!existing) {
      return jsonError("Friendship Award not found.", 404);
    }

    // Owner's awards are ALWAYS protected from deletion by guests/friends
    if (existing.sender_user_id === guard.space.owner_id) {
      return jsonError("You cannot delete the host's award.", 403);
    }

    let allowed = false;
    if (existing.sender_user_id !== null) {
      const supabase = await createSupabaseServerClient();
      const userId = supabase ? (await supabase.auth.getUser()).data.user?.id : null;
      allowed = Boolean(userId && userId === existing.sender_user_id);
    } else {
      const jar = await cookies();
      const ownedIds = (jar.get(GUEST_AWARDS_COOKIE)?.value ?? "")
        .split(",")
        .filter(Boolean);
      allowed = ownedIds.includes(awardId);
    }

    if (!allowed) {
      return jsonError("You can only delete awards you gave.", 403);
    }

    const { error } = await admin
      .from("friendship_awards")
      .delete()
      .eq("id", awardId)
      .eq("space_id", guard.space.id);

    if (error) {
      return jsonError("Unable to delete award right now.", 400);
    }

    return jsonOk({ deleted: true });
  } catch {
    return jsonError("Unable to delete award right now.", 503);
  }
}
