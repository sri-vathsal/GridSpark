import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { consumeRateLimit } from "@/lib/rate-limit";
import { findPredefinedAward } from "@/lib/awards";
import { friendshipAwardCreateSchema } from "@/lib/safety/moderation";
import { notifySpaceOwner } from "@/lib/spaces";
import {
  getChristmasParticipantContext,
  isMissingMigration0007Error,
  listFriendshipAwards,
} from "@/lib/christmas-features";

const uuidSchema = z.string().uuid();

export async function GET(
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

    const access = await getChristmasParticipantContext(
      session.user.id,
      spaceId
    );
    if (!access.ok) {
      return jsonError(access.message, access.status);
    }

    const { awards, migrationMissing } = await listFriendshipAwards(spaceId);
    if (migrationMissing) {
      return jsonError(
        "Friendship Awards database tables require migration 0007.",
        503
      );
    }

    return jsonOk({
      awards,
      role: access.ctx.role,
      ownerProfile: access.ctx.ownerProfile,
      partnerProfile: access.ctx.partnerProfile,
    });
  } catch {
    return jsonError("Unable to load Friendship Awards right now.", 503);
  }
}

export async function POST(
  request: Request,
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

    const [access, rateResult] = await Promise.all([
      getChristmasParticipantContext(session.user.id, spaceId),
      consumeRateLimit({
        scope: "participant:friendship_awards:create",
        identifier: `${session.user.id}:${spaceId}`,
        windowSeconds: 60,
        maxRequests: 25,
      }),
    ]);
    if (!access.ok) {
      return jsonError(access.message, access.status);
    }
    if (!rateResult.allowed) {
      return jsonError(
        rateResult.status === "rate_limited"
          ? "Too many awards sent at once. Please wait a moment."
          : "Friendship Awards are temporarily unavailable.",
        rateResult.status === "rate_limited" ? 429 : 503
      );
    }

    const parsed = await parseJsonBody(request, friendshipAwardCreateSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const otherParticipant =
      access.ctx.role === "owner"
        ? access.ctx.partnerProfile
        : access.ctx.ownerProfile;

    let category = parsed.data.category;
    let title = parsed.data.title;
    let description = parsed.data.description;
    let awardKey: string | null = null;

    if (!parsed.data.is_custom) {
      if (!parsed.data.award_key) {
        return jsonError("Please choose a valid award.", 400);
      }
      const preset = findPredefinedAward(parsed.data.award_key);
      if (!preset) {
        return jsonError("Selected predefined award was not found.", 400);
      }
      category = preset.category;
      title = preset.title;
      description = preset.description;
      awardKey = preset.key;
    }

    const recipientName =
      parsed.data.recipient_name ??
      otherParticipant?.display_name ??
      "My Dear Friend";

    const admin = createSupabaseAdminClient();
    const { data: award, error } = await admin
      .from("friendship_awards")
      .insert({
        space_id: spaceId,
        sender_user_id: session.user.id,
        recipient_user_id: otherParticipant?.id ?? null,
        sender_name: session.profile.display_name,
        recipient_name: recipientName,
        award_key: awardKey,
        category,
        title,
        description,
        personal_message: parsed.data.personal_message ?? null,
        is_custom: parsed.data.is_custom,
      })
      .select("*")
      .maybeSingle();

    if (isMissingMigration0007Error(error)) {
      return jsonError(
        "Friendship Awards database tables require migration 0007.",
        503
      );
    }
    if (error || !award) {
      return jsonError("Unable to send Friendship Award.", 400);
    }

    if (otherParticipant?.id) {
      await notifySpaceOwner({
        userId: otherParticipant.id,
        edition: "christmas",
        featureKey: "friendship_awards",
        title: "New Friendship Award received!",
        body: `${session.profile.display_name} gave you the "${title}"!`,
      });
    }

    return jsonOk({ award }, 201);
  } catch {
    return jsonError("Unable to send Friendship Award right now.", 503);
  }
}
