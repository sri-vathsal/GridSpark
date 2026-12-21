import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { spaceUpdateSchema } from "@/lib/safety/moderation";
import { hashSpacePasscode } from "@/lib/passcode";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PREMIERE_VIDEO_BUCKET } from "@/lib/premiere-video";
import {
  PREMIERE_PHOTO_BUCKET,
  parsePremiereExperienceConfig,
} from "@/lib/premiere-experience";
import { getOwnerSpace, toSafeOwnerSpace } from "@/lib/spaces";

const uuidSchema = z.string().uuid();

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

    const existing = await getOwnerSpace(
      session.supabase,
      session.user.id,
      spaceId
    );
    if (!existing) {
      return jsonError("Space not found.", 404);
    }

    const parsed = await parseJsonBody(request, spaceUpdateSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const { passcode, ...rest } = parsed.data;
    const updatePayload: {
      title?: string | null;
      passcode_hash?: string | null;
      accepting_responses?: boolean;
      unboxing_unlocked?: boolean;
      unlock_at?: string | null;
      premiere_timezone?: string;
    } = { ...rest };

    if (passcode !== undefined) {
      updatePayload.passcode_hash =
        passcode === null ? null : hashSpacePasscode(passcode);
    }

    if (Object.keys(updatePayload).length === 0) {
      return jsonError("No space fields provided.", 400);
    }

    const { data: updated, error } = await session.supabase
      .from("user_spaces")
      .update(updatePayload)
      .eq("id", spaceId)
      .eq("owner_id", session.user.id)
      .select(
        "id, owner_id, edition, season_year, title, share_code, passcode_hash, accepting_responses, unboxing_unlocked, unlock_at, premiere_timezone, created_at, updated_at"
      )
      .maybeSingle();

    if (error || !updated) {
      return jsonError("Unable to update space settings.", 400);
    }

    const { data: features } = await session.supabase
      .from("space_features")
      .select(
        "id, space_id, owner_id, feature_key, edition, is_enabled, custom_prompt, config_json, created_at, updated_at"
      )
      .eq("space_id", spaceId)
      .eq("owner_id", session.user.id);

    return jsonOk({ space: toSafeOwnerSpace(updated, features ?? []) });
  } catch {
    return jsonError("Unable to update workspace right now.", 503);
  }
}

export async function DELETE(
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

    const [{ data: videoToClean }, { data: premiereFeature }] = await Promise.all([
      session.supabase
        .from("midnight_premiere_videos")
        .select("storage_path")
        .eq("space_id", spaceId)
        .eq("owner_id", session.user.id)
        .maybeSingle(),
      session.supabase
        .from("space_features")
        .select("config_json")
        .eq("space_id", spaceId)
        .eq("owner_id", session.user.id)
        .eq("feature_key", "midnight_premiere")
        .maybeSingle(),
    ]);

    const photoPathsToClean = parsePremiereExperienceConfig(
      premiereFeature?.config_json
    )
      .slides.map((s) => s.storage_path)
      .filter((p): p is string => typeof p === "string" && p.length > 0);

    const { data: deleted, error } = await session.supabase
      .from("user_spaces")
      .delete()
      .eq("id", spaceId)
      .eq("owner_id", session.user.id)
      .select("id")
      .maybeSingle();

    if (error) {
      return jsonError("Unable to delete space.", 400);
    }
    if (!deleted) {
      return jsonError("Space not found.", 404);
    }

    if (videoToClean?.storage_path || photoPathsToClean.length > 0) {
      try {
        const admin = createSupabaseAdminClient();
        const tasks: Promise<unknown>[] = [];
        if (videoToClean?.storage_path) {
          tasks.push(
            admin.storage
              .from(PREMIERE_VIDEO_BUCKET)
              .remove([videoToClean.storage_path])
          );
        }
        if (photoPathsToClean.length > 0) {
          tasks.push(
            admin.storage
              .from(PREMIERE_PHOTO_BUCKET)
              .remove(photoPathsToClean)
          );
        }
        await Promise.allSettled(tasks);
      } catch {
        // Non-blocking storage cleanup after committed DB cascade
      }
    }

    return jsonOk({ deleted: true });
  } catch {
    return jsonError("Unable to delete workspace right now.", 503);
  }
}
