import { cookies } from "next/headers";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { validateGuestRequest } from "@/lib/guest-guard";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import {
  containsBlockedContent,
  friendshipAwardCreateSchema,
  sanitizeUserText,
} from "@/lib/safety/moderation";
import { listFriendshipAwards } from "@/lib/christmas-features";
import { notifySpaceOwner } from "@/lib/spaces";

const GUEST_AWARDS_COOKIE = "gs_guest_awards";

const guestAwardCreateSchema = friendshipAwardCreateSchema.extend({
  sender_name: z
    .string()
    .transform((v) => sanitizeUserText(v))
    .refine((v) => v.length >= 1 && v.length <= 40, {
      message: "Your name must be between 1 and 40 characters.",
    })
    .refine((v) => !containsBlockedContent(v), {
      message: "Your name contains unsafe language.",
    })
    .optional(),
});

async function getCurrentUserId(): Promise<string | null> {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return null;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user?.id ?? null;
  } catch {
    return null;
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  try {
    const { shareCode } = await context.params;
    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: "guest:awards:read",
      windowSeconds: 60,
      maxRequests: 60,
      expectedEdition: "christmas",
      requirePasscode: false,
      requireAcceptingResponses: false,
    });
    if (!guard.ok) return guard.response;

    const awardsRes = await listFriendshipAwards(guard.space.id);
    return jsonOk({
      awards: awardsRes.awards.map((a) => ({
        ...a,
        owner_id: "",
        sender_user_id: a.sender_user_id === guard.space.owner_id ? "owner" : null,
      })),
    });
  } catch {
    return jsonError("Unable to load Friendship Awards right now.", 503);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  try {
    const { shareCode } = await context.params;
    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: "guest:awards:create",
      windowSeconds: 60,
      maxRequests: 15,
      expectedEdition: "christmas",
      requiredFeatureKey: "friendship_awards",
      requirePasscode: false,
      requireAcceptingResponses: false,
    });
    if (!guard.ok) return guard.response;

    const parsed = await parseJsonBody(request, guestAwardCreateSchema);
    if (!parsed.ok) return parsed.response;

    const admin = createSupabaseAdminClient();
    const { data: ownerProf } = await admin
      .from("profiles")
      .select("display_name")
      .eq("id", guard.space.owner_id)
      .maybeSingle();

    const userId = await getCurrentUserId();
    const senderName = parsed.data.sender_name || "Friend";
    const recipientName = ownerProf?.display_name ?? "Host";

    const { data: award, error } = await admin
      .from("friendship_awards")
      .insert({
        space_id: guard.space.id,
        sender_user_id: userId,
        recipient_user_id: guard.space.owner_id,
        sender_name: senderName,
        recipient_name: recipientName,
        award_key: parsed.data.award_key ?? null,
        category: parsed.data.category,
        title: parsed.data.title,
        description: parsed.data.description,
        personal_message: parsed.data.personal_message ?? null,
        is_custom: parsed.data.is_custom,
        is_revealed: false,
      })
      .select("*")
      .maybeSingle();

    if (error || !award) {
      return jsonError("Unable to send Friendship Award right now.", 400);
    }

    await notifySpaceOwner({
      userId: guard.space.owner_id,
      edition: "christmas",
      featureKey: "friendship_awards",
      title: `${senderName} gave you a Friendship Award!`,
      body: `"${award.title}" is waiting in your Friendship Awards.`,
    });

    const jar = await cookies();
    const existingIds = (jar.get(GUEST_AWARDS_COOKIE)?.value ?? "")
      .split(",")
      .filter(Boolean)
      .slice(-40);
    jar.set(GUEST_AWARDS_COOKIE, [...existingIds, award.id].join(","), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return jsonOk(
      {
        award: {
          ...award,
          owner_id: "",
          sender_user_id:
            award.sender_user_id === guard.space.owner_id ? "owner" : null,
        },
        editableByGuest: true,
      },
      201
    );
  } catch {
    return jsonError("Unable to send Friendship Award right now.", 503);
  }
}
