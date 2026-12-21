import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  virtualTreeConfigUpdateSchema,
  virtualTreeDecorationCreateSchema,
} from "@/lib/safety/moderation";
import { notifySpaceOwner } from "@/lib/spaces";
import {
  getChristmasParticipantContext,
  isMissingMigration0007Error,
  listVirtualTreeState,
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

    const state = await listVirtualTreeState(spaceId);
    if (state.migrationMissing) {
      return jsonError(
        "Our Virtual Christmas Tree requires migration 0008.",
        503
      );
    }

    return jsonOk({
      config: state.config,
      decorations: state.decorations,
      role: access.ctx.role,
      ownerProfile: access.ctx.ownerProfile,
      partnerProfile: access.ctx.partnerProfile,
    });
  } catch {
    return jsonError("Unable to load Virtual Christmas Tree right now.", 503);
  }
}

export async function PATCH(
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

    const parsed = await parseJsonBody(request, virtualTreeConfigUpdateSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const { version, ...patchFields } = parsed.data;
    if (Object.keys(patchFields).length === 0) {
      return jsonError("No tree settings provided to update.", 400);
    }

    // Ensure config exists first
    await listVirtualTreeState(spaceId);

    const admin = createSupabaseAdminClient();
    const { data: updated, error } = await admin
      .from("virtual_tree_configs")
      .update({
        ...patchFields,
        updated_by_user_id: session.user.id,
      })
      .eq("space_id", spaceId)
      .eq("version", version)
      .select("*")
      .maybeSingle();

    if (isMissingMigration0007Error(error)) {
      return jsonError(
        "Our Virtual Christmas Tree requires migration 0008.",
        503
      );
    }
    if (error) {
      return jsonError("Unable to update tree theme & ambiance.", 400);
    }

    if (!updated) {
      const { data: current } = await admin
        .from("virtual_tree_configs")
        .select("*")
        .eq("space_id", spaceId)
        .maybeSingle();
      if (current) {
        return jsonError(
          "Your friend just updated the tree settings. Synced latest state to avoid overwriting.",
          409
        );
      }
      return jsonError("Virtual Christmas Tree config not found.", 404);
    }

    return jsonOk({ config: updated });
  } catch {
    return jsonError("Unable to update tree settings right now.", 503);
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
      scope: "participant:virtual_tree:create",
      identifier: `${session.user.id}:${spaceId}`,
      windowSeconds: 60,
      maxRequests: 30,
    });
    if (!rateResult.allowed) {
      return jsonError(
        rateResult.status === "rate_limited"
          ? "Too many decorations placed at once. Please wait a moment."
          : "Virtual Christmas Tree is temporarily unavailable.",
        rateResult.status === "rate_limited" ? 429 : 503
      );
    }

    const parsed = await parseJsonBody(
      request,
      virtualTreeDecorationCreateSchema
    );
    if (!parsed.ok) {
      return parsed.response;
    }

    const admin = createSupabaseAdminClient();
    const { count } = await admin
      .from("virtual_tree_decorations")
      .select("id", { count: "exact", head: true })
      .eq("space_id", spaceId);

    if ((count ?? 0) >= 60) {
      return jsonError(
        "This Virtual Christmas Tree has reached its 60-decoration capacity.",
        400
      );
    }

    const decorationType = parsed.data.decoration_type ?? "ornament";
    const decorationShape = parsed.data.shape ?? "bauble";
    const decorationColor = parsed.data.color ?? "crimson";
    const posX = Number((parsed.data.pos_x ?? 50).toFixed(2));
    const posY = Number((parsed.data.pos_y ?? 50).toFixed(2));

    const { data: decoration, error } = await admin
      .from("virtual_tree_decorations")
      .insert({
        space_id: spaceId,
        author_user_id: session.user.id,
        author_name: session.profile.display_name,
        author_initials: parsed.data.author_initials ?? null,
        decoration_type: decorationType,
        shape: decorationShape,
        color: decorationColor,
        message: parsed.data.message,
        photo_url: parsed.data.photo_url ?? null,
        pos_x: posX,
        pos_y: posY,
      })
      .select("*")
      .maybeSingle();

    if (isMissingMigration0007Error(error)) {
      return jsonError(
        "Our Virtual Christmas Tree requires migration 0008.",
        503
      );
    }
    if (error || !decoration) {
      return jsonError("Unable to hang decoration on the tree.", 400);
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
        title: "Virtual Christmas Tree decorated!",
        body: `${session.profile.display_name} hung a new ${decorationType.replace("_", " ")} on your tree.`,
      });
    }

    return jsonOk({ decoration }, 201);
  } catch {
    return jsonError("Unable to save decoration right now.", 503);
  }
}
