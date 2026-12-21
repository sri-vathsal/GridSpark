import crypto from "node:crypto";
import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { getOwnerSpace } from "@/lib/spaces";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { premiereUploadInitSchema } from "@/lib/safety/moderation";
import {
  MAX_PREMIERE_VIDEO_BYTES,
  PREMIERE_VIDEO_BUCKET,
} from "@/lib/premiere-video";

const uuidSchema = z.string().uuid();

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

    const rateResult = await consumeRateLimit({
      scope: "owner:premiere_video:upload_init",
      identifier: `${session.user.id}:${space.id}`,
      windowSeconds: 300,
      maxRequests: 15,
    });
    if (!rateResult.allowed) {
      return jsonError(
        rateResult.status === "rate_limited"
          ? "Too many upload attempts. Please wait a few minutes."
          : "Video upload is temporarily unavailable.",
        rateResult.status === "rate_limited" ? 429 : 503
      );
    }

    const parsed = await parseJsonBody(request, premiereUploadInitSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    // Ensure private bucket exists (idempotent guard on test project)
    const admin = createSupabaseAdminClient();
    const { data: bucket } = await admin.storage.getBucket(PREMIERE_VIDEO_BUCKET);
    if (!bucket) {
      await admin.storage.createBucket(PREMIERE_VIDEO_BUCKET, {
        public: false,
        fileSizeLimit: MAX_PREMIERE_VIDEO_BYTES,
        allowedMimeTypes: ["video/mp4"],
      });
    }

    const storagePath = `${space.id}/${session.user.id}/${crypto.randomUUID()}.mp4`;
    const { data: signed, error: signErr } = await admin.storage
      .from(PREMIERE_VIDEO_BUCKET)
      .createSignedUploadUrl(storagePath);

    if (signErr || !signed?.signedUrl) {
      return jsonError("Unable to initialize secure video upload.", 503);
    }

    return jsonOk({
      uploadUrl: signed.signedUrl,
      token: signed.token,
      path: storagePath,
      maxSizeBytes: MAX_PREMIERE_VIDEO_BYTES,
    });
  } catch {
    return jsonError("Unable to initialize video upload right now.", 503);
  }
}
