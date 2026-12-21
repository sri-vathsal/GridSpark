import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { getOwnerSpace } from "@/lib/spaces";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { SpaceFeatureConfig } from "@/types/database";
import {
  PREMIERE_PHOTO_BUCKET,
  jsonByteSize,
  parsePremiereExperienceConfig,
  premiereExperienceUpdateSchema,
  type PremiereSlideSigned,
  type PremiereSlideStored,
} from "@/lib/premiere-experience";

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

    const { data: feature } = await session.supabase
      .from("space_features")
      .select("config_json")
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id)
      .eq("feature_key", "midnight_premiere")
      .maybeSingle();

    const experience = parsePremiereExperienceConfig(feature?.config_json);
    const admin = createSupabaseAdminClient();

    const slides: PremiereSlideSigned[] = await Promise.all(
      experience.slides.map(async (slide) => {
        const { data: signed } = await admin.storage
          .from(PREMIERE_PHOTO_BUCKET)
          .createSignedUrl(slide.storage_path, 300);
        return {
          id: slide.id,
          url: signed?.signedUrl ?? "",
          caption: slide.caption,
          storage_path: slide.storage_path,
        };
      })
    );

    return jsonOk({
      experience,
      slides: slides.filter((s) => Boolean(s.url)),
      reactions: experience.reactions,
    });
  } catch {
    return jsonError("Unable to load Our Story premiere settings.", 503);
  }
}

export async function PUT(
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

    const parsed = await parseJsonBody(request, premiereExperienceUpdateSchema);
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

    // Reorder ONLY existing uploaded slides belonging to this space (never inject arbitrary paths)
    let orderedSlides: PremiereSlideStored[] = existing.slides;
    if (parsed.data.slide_order && parsed.data.slide_order.length > 0) {
      const byId = new Map(existing.slides.map((s) => [s.id, s]));
      const next: PremiereSlideStored[] = [];
      const seen = new Set<string>();
      for (const id of parsed.data.slide_order) {
        const match = byId.get(id);
        if (match && !seen.has(id)) {
          seen.add(id);
          next.push(match);
        }
      }
      for (const slide of existing.slides) {
        if (!seen.has(slide.id)) {
          next.push(slide);
        }
      }
      orderedSlides = next;
    }

    const nextConfig = {
      premiere_title: parsed.data.premiere_title,
      opening_message: parsed.data.opening_message,
      final_message: parsed.data.final_message,
      music_track: parsed.data.music_track,
      music_url: parsed.data.music_url,
      slides: orderedSlides,
      reactions: existing.reactions,
    };

    if (jsonByteSize(nextConfig) > 7400) {
      return jsonError(
        "Premiere settings are too large. Please shorten your messages slightly.",
        400
      );
    }

    const { error } = await session.supabase.from("space_features").upsert(
      {
        space_id: space.id,
        owner_id: session.user.id,
        feature_key: "midnight_premiere",
        config_json: nextConfig as unknown as SpaceFeatureConfig,
      },
      { onConflict: "space_id,feature_key" }
    );

    if (error) {
      return jsonError("Unable to save Our Story premiere settings.", 400);
    }

    return jsonOk({
      experience: nextConfig,
    });
  } catch {
    return jsonError("Unable to save Our Story premiere settings right now.", 503);
  }
}
