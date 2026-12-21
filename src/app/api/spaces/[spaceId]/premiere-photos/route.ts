import crypto from "node:crypto";
import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { getOwnerSpace } from "@/lib/spaces";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { containsBlockedContent, sanitizeUserText } from "@/lib/safety/moderation";
import type { SpaceFeatureConfig } from "@/types/database";
import {
  ALLOWED_PREMIERE_IMAGE_TYPES,
  MAX_PREMIERE_PHOTO_BYTES,
  MAX_PREMIERE_SLIDES,
  PREMIERE_PHOTO_BUCKET,
  jsonByteSize,
  parsePremiereExperienceConfig,
  validatePremiereImageUpload,
} from "@/lib/premiere-experience";

const uuidSchema = z.string().uuid();
const deletePhotoSchema = z.object({ slide_id: z.string().min(1).max(64) }).strict();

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

    const formData = await request.formData();
    const file = formData.get("file");
    const rawCaption = formData.get("caption");
    const caption =
      typeof rawCaption === "string"
        ? sanitizeUserText(rawCaption).slice(0, 120)
        : "";

    if (caption && containsBlockedContent(caption)) {
      return jsonError("Please keep photo captions respectful.", 400);
    }

    if (!(file instanceof File)) {
      return jsonError("Please select an image file to upload.", 400);
    }
    if (file.size <= 0 || file.size > MAX_PREMIERE_PHOTO_BYTES) {
      return jsonError("Photo must be smaller than 5 MB.", 400);
    }
    if (
      !ALLOWED_PREMIERE_IMAGE_TYPES.includes(
        file.type.trim().toLowerCase() as (typeof ALLOWED_PREMIERE_IMAGE_TYPES)[number]
      )
    ) {
      return jsonError("Only JPG, PNG, or WebP photos are supported.", 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const imageCheck = validatePremiereImageUpload({
      fileName: file.name,
      declaredMime: file.type,
      bytes: buffer,
    });
    if (!imageCheck.ok) {
      return jsonError(imageCheck.error, 400);
    }

    const admin = createSupabaseAdminClient();
    const { data: existingRow } = await admin
      .from("space_features")
      .select("config_json")
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id)
      .eq("feature_key", "midnight_premiere")
      .maybeSingle();

    const existing = parsePremiereExperienceConfig(existingRow?.config_json);
    if (existing.slides.length >= MAX_PREMIERE_SLIDES) {
      return jsonError(
        `Memory Slideshow supports up to ${MAX_PREMIERE_SLIDES} photos.`,
        400
      );
    }

    const { data: bucket } = await admin.storage.getBucket(PREMIERE_PHOTO_BUCKET);
    if (!bucket) {
      await admin.storage.createBucket(PREMIERE_PHOTO_BUCKET, {
        public: false,
        fileSizeLimit: MAX_PREMIERE_PHOTO_BYTES,
        allowedMimeTypes: [...ALLOWED_PREMIERE_IMAGE_TYPES],
      });
    }

    const slideId = crypto.randomUUID().slice(0, 12);
    const storagePath = `${space.id}/${session.user.id}/${slideId}.${imageCheck.format.ext}`;

    const { error: uploadErr } = await admin.storage
      .from(PREMIERE_PHOTO_BUCKET)
      .upload(storagePath, buffer, {
        contentType: imageCheck.format.mime,
        upsert: false,
      });

    if (uploadErr) {
      return jsonError("Unable to upload photo to private vault.", 503);
    }

    const nextConfig = {
      ...existing,
      slides: [...existing.slides, { id: slideId, storage_path: storagePath, caption }],
    };

    if (jsonByteSize(nextConfig) > 7400) {
      await admin.storage.from(PREMIERE_PHOTO_BUCKET).remove([storagePath]);
      return jsonError("Premiere config size limit reached. Shorten text first.", 400);
    }

    const { error: saveErr } = await session.supabase
      .from("space_features")
      .upsert(
        {
          space_id: space.id,
          owner_id: session.user.id,
          feature_key: "midnight_premiere",
          config_json: nextConfig as unknown as SpaceFeatureConfig,
        },
        { onConflict: "space_id,feature_key" }
      );

    if (saveErr) {
      await admin.storage.from(PREMIERE_PHOTO_BUCKET).remove([storagePath]);
      return jsonError("Unable to save photo metadata.", 400);
    }

    const { data: signed } = await admin.storage
      .from(PREMIERE_PHOTO_BUCKET)
      .createSignedUrl(storagePath, 300);

    return jsonOk(
      {
        slide: {
          id: slideId,
          url: signed?.signedUrl ?? "",
          caption,
          storage_path: storagePath,
        },
      },
      201
    );
  } catch {
    return jsonError("Unable to upload slideshow photo right now.", 503);
  }
}

export async function DELETE(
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

    const parsed = await parseJsonBody(request, deletePhotoSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const admin = createSupabaseAdminClient();
    const { data: existingRow } = await admin
      .from("space_features")
      .select("config_json")
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id)
      .eq("feature_key", "midnight_premiere")
      .maybeSingle();

    const existing = parsePremiereExperienceConfig(existingRow?.config_json);
    const target = existing.slides.find((s) => s.id === parsed.data.slide_id);
    if (!target) {
      return jsonError("Slide photo not found.", 404);
    }

    const nextConfig = {
      ...existing,
      slides: existing.slides.filter((s) => s.id !== target.id),
    };

    const { error: saveErr } = await session.supabase
      .from("space_features")
      .upsert(
        {
          space_id: space.id,
          owner_id: session.user.id,
          feature_key: "midnight_premiere",
          config_json: nextConfig as unknown as SpaceFeatureConfig,
        },
        { onConflict: "space_id,feature_key" }
      );

    if (saveErr) {
      return jsonError("Unable to remove photo from slideshow.", 400);
    }

    await admin.storage.from(PREMIERE_PHOTO_BUCKET).remove([target.storage_path]);

    return jsonOk({ deleted: true, slide_id: target.id });
  } catch {
    return jsonError("Unable to delete slideshow photo right now.", 503);
  }
}
