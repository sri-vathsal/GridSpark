import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateGuestRequest } from "@/lib/guest-guard";
import { jsonOk, parseJsonBody } from "@/lib/http";
import { isRevealUnlocked } from "@/lib/spaces";
import { premiereGuestPlaybackSchema } from "@/lib/safety/moderation";
import { PREMIERE_VIDEO_BUCKET } from "@/lib/premiere-video";
import { isMissingMigration0007Error } from "@/lib/christmas-features";
import {
  PREMIERE_PHOTO_BUCKET,
  parsePremiereExperienceConfig,
  toPublicPremiereExperience,
  type PremiereSlideSigned,
} from "@/lib/premiere-experience";

export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  try {
    const { shareCode } = await context.params;
    const parsed = await parseJsonBody(request, premiereGuestPlaybackSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: "guest:new_year:premiere_playback",
      windowSeconds: 60,
      maxRequests: 30,
      expectedEdition: "new-year",
      requiredFeatureKey: "midnight_premiere",
      passcode: parsed.data.passcode,
      requirePasscode: true,
      requireAcceptingResponses: false,
    });

    if (!guard.ok) {
      return guard.response;
    }

    const admin = createSupabaseAdminClient();
    const [{ data: spaceMeta }, { data: featureRow }, videoRes] =
      await Promise.all([
        admin
          .from("user_spaces")
          .select("unboxing_unlocked, unlock_at, premiere_timezone")
          .eq("id", guard.space.id)
          .maybeSingle(),
        admin
          .from("space_features")
          .select("config_json")
          .eq("space_id", guard.space.id)
          .eq("owner_id", guard.space.owner_id)
          .eq("feature_key", "midnight_premiere")
          .maybeSingle(),
        admin
          .from("midnight_premiere_videos")
          .select("storage_path, greeting_message, duration_seconds")
          .eq("space_id", guard.space.id)
          .eq("owner_id", guard.space.owner_id)
          .maybeSingle(),
      ]);

    const serverNowIso = new Date().toISOString();
    const unlocked = spaceMeta ? isRevealUnlocked(spaceMeta) : false;
    const experienceCfg = parsePremiereExperienceConfig(featureRow?.config_json);
    const hasVideo =
      !isMissingMigration0007Error(videoRes.error) && Boolean(videoRes.data);
    const video = videoRes.data;

    // CRITICAL PRIVACY GATE: Never expose video URLs, private photos, opening/final messages,
    // music URLs, or reactions before server-verified unlock!
    if (!unlocked) {
      return jsonOk({
        unlocked: false,
        hasVideo,
        photoCount: experienceCfg.slides.length,
        premiereTitle: experienceCfg.premiere_title,
        unlockAt: spaceMeta?.unlock_at ?? null,
        premiereTimezone: spaceMeta?.premiere_timezone ?? "Asia/Kolkata",
        serverNow: serverNowIso,
        playbackUrl: null,
        greetingMessage: null,
        durationSeconds: null,
        slides: [],
        experience: null,
        reactions: [],
      });
    }

    const [signedVideoRes, signedSlides] = await Promise.all([
      video
        ? admin.storage
            .from(PREMIERE_VIDEO_BUCKET)
            .createSignedUrl(video.storage_path, 120)
        : Promise.resolve({ data: null }),
      Promise.all(
        experienceCfg.slides.map(
          async (slide): Promise<PremiereSlideSigned | null> => {
            const { data: signed } = await admin.storage
              .from(PREMIERE_PHOTO_BUCKET)
              .createSignedUrl(slide.storage_path, 300);
            if (!signed?.signedUrl) return null;
            return {
              id: slide.id,
              url: signed.signedUrl,
              caption: slide.caption,
            };
          }
        )
      ),
    ]);

    return jsonOk({
      unlocked: true,
      hasVideo,
      photoCount: experienceCfg.slides.length,
      premiereTitle: experienceCfg.premiere_title,
      unlockAt: spaceMeta?.unlock_at ?? null,
      premiereTimezone: spaceMeta?.premiere_timezone ?? "Asia/Kolkata",
      serverNow: serverNowIso,
      playbackUrl: signedVideoRes.data?.signedUrl ?? null,
      greetingMessage: video?.greeting_message ?? null,
      durationSeconds: video?.duration_seconds ?? null,
      slides: signedSlides.filter((s): s is PremiereSlideSigned => s !== null),
      experience: toPublicPremiereExperience(experienceCfg),
      reactions: experienceCfg.reactions,
    });
  } catch {
    return jsonOk({
      unlocked: false,
      hasVideo: false,
      photoCount: 0,
      premiereTitle: "Our Story – A Little Piece of Forever",
      unlockAt: null,
      premiereTimezone: "Asia/Kolkata",
      serverNow: new Date().toISOString(),
      playbackUrl: null,
      greetingMessage: null,
      durationSeconds: null,
      slides: [],
      experience: null,
      reactions: [],
    });
  }
}
