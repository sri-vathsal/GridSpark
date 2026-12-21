import type { Database } from "@/types/database";
import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { getOwnerSpace, toSafeOwnerSpace } from "@/lib/spaces";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  premiereVideoPatchSchema,
  premiereVideoSaveSchema,
} from "@/lib/safety/moderation";
import {
  MAX_PREMIERE_VIDEO_BYTES,
  PREMIERE_VIDEO_BUCKET,
} from "@/lib/premiere-video";
import { isMissingMigration0007Error } from "@/lib/christmas-features";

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

    const space = await getOwnerSpace(
      session.supabase,
      session.user.id,
      spaceId
    );
    if (!space || space.edition !== "new-year") {
      return jsonError("New Year workspace not found.", 404);
    }

    const { data: video, error } = await session.supabase
      .from("midnight_premiere_videos")
      .select("*")
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id)
      .maybeSingle();

    if (isMissingMigration0007Error(error)) {
      return jsonError(
        "Midnight Premiere video storage requires migration 0008.",
        503
      );
    }

    if (!video) {
      return jsonOk({ video: null, signedPreviewUrl: null });
    }

    const admin = createSupabaseAdminClient();
    const { data: signed } = await admin.storage
      .from(PREMIERE_VIDEO_BUCKET)
      .createSignedUrl(video.storage_path, 120);

    return jsonOk({
      video,
      signedPreviewUrl: signed?.signedUrl ?? null,
    });
  } catch {
    return jsonError("Unable to load Midnight Premiere video right now.", 503);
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

    const space = await getOwnerSpace(
      session.supabase,
      session.user.id,
      spaceId
    );
    if (!space || space.edition !== "new-year") {
      return jsonError("New Year workspace not found.", 404);
    }

    const parsed = await parseJsonBody(request, premiereVideoSaveSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const expectedPrefix = `${space.id}/${session.user.id}/`;
    if (!parsed.data.storage_path.startsWith(expectedPrefix)) {
      return jsonError("Invalid video storage path for this workspace.", 403);
    }

    const admin = createSupabaseAdminClient();
    const fileNamePart = parsed.data.storage_path.slice(expectedPrefix.length);
    const { data: storedList, error: listErr } = await admin.storage
      .from(PREMIERE_VIDEO_BUCKET)
      .list(`${space.id}/${session.user.id}`, { search: fileNamePart });

    const storedObj = storedList?.find((f) => f.name === fileNamePart);
    if (listErr || !storedObj) {
      return jsonError(
        "Uploaded video file could not be verified in secure storage.",
        400
      );
    }

    const storedSize = Number(
      (storedObj.metadata as { size?: number } | null)?.size ??
        parsed.data.file_size_bytes
    );
    const storedMime = (storedObj.metadata as { mimetype?: string } | null)
      ?.mimetype;
    if (
      storedSize <= 0 ||
      storedSize > MAX_PREMIERE_VIDEO_BYTES ||
      (storedMime && storedMime !== "video/mp4")
    ) {
      await admin.storage
        .from(PREMIERE_VIDEO_BUCKET)
        .remove([parsed.data.storage_path]);
      return jsonError(
        "Uploaded video violates format (MP4) or 50 MB size limit.",
        400
      );
    }

    // Check if replacing an earlier video
    const { data: previousVideo } = await admin
      .from("midnight_premiere_videos")
      .select("storage_path")
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id)
      .maybeSingle();

    const { data: savedVideo, error: upsertErr } = await admin
      .from("midnight_premiere_videos")
      .upsert(
        {
          space_id: space.id,
          owner_id: session.user.id,
          edition: "new-year",
          storage_path: parsed.data.storage_path,
          original_filename: parsed.data.original_filename,
          mime_type: "video/mp4",
          file_size_bytes: storedSize,
          duration_seconds: parsed.data.duration_seconds ?? null,
          greeting_message: parsed.data.greeting_message ?? null,
          reveal_timezone: parsed.data.reveal_timezone,
        },
        { onConflict: "space_id" }
      )
      .select("*")
      .maybeSingle();

    if (isMissingMigration0007Error(upsertErr)) {
      return jsonError(
        "Midnight Premiere video storage requires migration 0008.",
        503
      );
    }
    if (upsertErr || !savedVideo) {
      return jsonError("Unable to save uploaded video metadata.", 400);
    }

    await admin
      .from("user_spaces")
      .update({ premiere_timezone: parsed.data.reveal_timezone })
      .eq("id", space.id)
      .eq("owner_id", session.user.id);

    if (
      previousVideo?.storage_path &&
      previousVideo.storage_path !== parsed.data.storage_path
    ) {
      await admin.storage
        .from(PREMIERE_VIDEO_BUCKET)
        .remove([previousVideo.storage_path]);
    }

    const { data: signed } = await admin.storage
      .from(PREMIERE_VIDEO_BUCKET)
      .createSignedUrl(savedVideo.storage_path, 120);

    return jsonOk({
      video: savedVideo,
      signedPreviewUrl: signed?.signedUrl ?? null,
    });
  } catch {
    return jsonError("Unable to save surprise video right now.", 503);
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

    const space = await getOwnerSpace(
      session.supabase,
      session.user.id,
      spaceId
    );
    if (!space || space.edition !== "new-year") {
      return jsonError("New Year workspace not found.", 404);
    }

    const parsed = await parseJsonBody(request, premiereVideoPatchSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const spaceUpdates: Database["public"]["Tables"]["user_spaces"]["Update"] =
      {};
    if (parsed.data.unlock_at !== undefined) {
      spaceUpdates.unlock_at = parsed.data.unlock_at;
    }
    if (parsed.data.unboxing_unlocked !== undefined) {
      spaceUpdates.unboxing_unlocked = parsed.data.unboxing_unlocked;
    }
    if (parsed.data.reveal_timezone !== undefined) {
      spaceUpdates.premiere_timezone = parsed.data.reveal_timezone;
    }

    let updatedSpaceRow = space;
    if (Object.keys(spaceUpdates).length > 0) {
      const { data: sp, error: spErr } = await session.supabase
        .from("user_spaces")
        .update(spaceUpdates)
        .eq("id", space.id)
        .eq("owner_id", session.user.id)
        .select(
          "id, owner_id, edition, season_year, title, share_code, passcode_hash, accepting_responses, unboxing_unlocked, unlock_at, premiere_timezone, created_at, updated_at"
        )
        .maybeSingle();
      if (spErr || !sp) {
        return jsonError("Unable to update reveal schedule.", 400);
      }
      updatedSpaceRow = sp;
    }

    const videoUpdates: Database["public"]["Tables"]["midnight_premiere_videos"]["Update"] =
      {};
    if (parsed.data.greeting_message !== undefined) {
      videoUpdates.greeting_message = parsed.data.greeting_message;
    }
    if (parsed.data.reveal_timezone !== undefined) {
      videoUpdates.reveal_timezone = parsed.data.reveal_timezone;
    }

    const admin = createSupabaseAdminClient();
    let videoRow = null;
    if (Object.keys(videoUpdates).length > 0) {
      const { data: v } = await admin
        .from("midnight_premiere_videos")
        .update(videoUpdates)
        .eq("space_id", space.id)
        .eq("owner_id", session.user.id)
        .select("*")
        .maybeSingle();
      videoRow = v ?? null;
    } else {
      const { data: v } = await admin
        .from("midnight_premiere_videos")
        .select("*")
        .eq("space_id", space.id)
        .eq("owner_id", session.user.id)
        .maybeSingle();
      videoRow = v ?? null;
    }

    const { data: features } = await session.supabase
      .from("space_features")
      .select("*")
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id);

    return jsonOk({
      space: toSafeOwnerSpace(updatedSpaceRow, features ?? []),
      video: videoRow,
    });
  } catch {
    return jsonError("Unable to update Midnight Premiere schedule.", 503);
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

    const space = await getOwnerSpace(
      session.supabase,
      session.user.id,
      spaceId
    );
    if (!space || space.edition !== "new-year") {
      return jsonError("New Year workspace not found.", 404);
    }

    const { data: existing, error: findErr } = await session.supabase
      .from("midnight_premiere_videos")
      .select("id, storage_path")
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id)
      .maybeSingle();

    if (isMissingMigration0007Error(findErr)) {
      return jsonError(
        "Midnight Premiere video storage requires migration 0008.",
        503
      );
    }
    if (!existing) {
      return jsonError("No uploaded surprise video found.", 404);
    }

    const admin = createSupabaseAdminClient();
    await admin.storage
      .from(PREMIERE_VIDEO_BUCKET)
      .remove([existing.storage_path]);

    const { error: delErr } = await session.supabase
      .from("midnight_premiere_videos")
      .delete()
      .eq("id", existing.id)
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id);

    if (delErr) {
      return jsonError("Unable to delete surprise video.", 400);
    }

    return jsonOk({ deleted: true });
  } catch {
    return jsonError("Unable to delete surprise video right now.", 503);
  }
}
