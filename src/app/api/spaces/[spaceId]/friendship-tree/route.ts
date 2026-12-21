import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { consumeRateLimit } from "@/lib/rate-limit";
import { friendshipTreeItemCreateSchema } from "@/lib/safety/moderation";
import { notifySpaceOwner } from "@/lib/spaces";
import {
  getChristmasParticipantContext,
  isMissingMigration0007Error,
  listSharedTreeItems,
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

    const { items, migrationMissing } = await listSharedTreeItems(spaceId);
    if (migrationMissing) {
      return jsonError(
        "Shared Friendship Tree database tables require migration 0007.",
        503
      );
    }

    return jsonOk({
      items,
      role: access.ctx.role,
      ownerProfile: access.ctx.ownerProfile,
      partnerProfile: access.ctx.partnerProfile,
      inviteCode:
        access.ctx.role === "owner"
          ? (access.ctx.connection?.invite_code ?? null)
          : null,
    });
  } catch {
    return jsonError("Unable to load Friendship Tree right now.", 503);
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

    const access = await getChristmasParticipantContext(
      session.user.id,
      spaceId
    );
    if (!access.ok) {
      return jsonError(access.message, access.status);
    }

    const rateResult = await consumeRateLimit({
      scope: "participant:friendship_tree:create",
      identifier: `${session.user.id}:${spaceId}`,
      windowSeconds: 60,
      maxRequests: 20,
    });
    if (!rateResult.allowed) {
      return jsonError(
        rateResult.status === "rate_limited"
          ? "Too many tree updates. Please wait a moment."
          : "Friendship Tree updates are temporarily unavailable.",
        rateResult.status === "rate_limited" ? 429 : 503
      );
    }

    const parsed = await parseJsonBody(request, friendshipTreeItemCreateSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const admin = createSupabaseAdminClient();
    const { data: item, error } = await admin
      .from("friendship_tree_items")
      .insert({
        space_id: spaceId,
        author_user_id: session.user.id,
        author_name: session.profile.display_name,
        item_type: parsed.data.item_type,
        title: parsed.data.title,
        content: parsed.data.content,
        ornament_style: parsed.data.ornament_style ?? null,
        milestone_date: parsed.data.milestone_date ?? null,
        photo_url: parsed.data.photo_url ?? null,
      })
      .select("*")
      .maybeSingle();

    if (isMissingMigration0007Error(error)) {
      return jsonError(
        "Shared Friendship Tree database tables require migration 0007.",
        503
      );
    }
    if (error || !item) {
      return jsonError("Unable to add item to Friendship Tree.", 400);
    }

    const otherParticipantId =
      access.ctx.role === "owner"
        ? access.ctx.partnerProfile?.id
        : access.ctx.ownerProfile.id;
    if (otherParticipantId) {
      await notifySpaceOwner({
        userId: otherParticipantId,
        edition: "christmas",
        featureKey: "friendship_tree",
        title: "Friendship Tree updated",
        body: `${session.profile.display_name} added "${parsed.data.title}" to your shared Friendship Tree.`,
      });
    }

    return jsonOk({ item }, 201);
  } catch {
    return jsonError("Unable to save Friendship Tree item right now.", 503);
  }
}
