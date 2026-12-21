import crypto from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateGuestRequest } from "@/lib/guest-guard";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { isRevealUnlocked, notifySpaceOwner } from "@/lib/spaces";
import type { SpaceFeatureConfig } from "@/types/database";
import {
  MAX_PREMIERE_REACTIONS,
  PREMIERE_REACTION_OPTIONS,
  jsonByteSize,
  parsePremiereExperienceConfig,
  premiereGuestReactionSchema,
} from "@/lib/premiere-experience";

export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  try {
    const { shareCode } = await context.params;
    const parsed = await parseJsonBody(request, premiereGuestReactionSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: "guest:new_year:premiere_reaction",
      windowSeconds: 60,
      maxRequests: 15,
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
    const { data: spaceMeta } = await admin
      .from("user_spaces")
      .select("unboxing_unlocked, unlock_at")
      .eq("id", guard.space.id)
      .maybeSingle();

    if (!spaceMeta || !isRevealUnlocked(spaceMeta)) {
      return jsonError(
        "Reactions unlock once the Midnight Premiere has begun.",
        403
      );
    }

    const { data: featureRow } = await admin
      .from("space_features")
      .select("config_json")
      .eq("space_id", guard.space.id)
      .eq("owner_id", guard.space.owner_id)
      .eq("feature_key", "midnight_premiere")
      .maybeSingle();

    const existing = parsePremiereExperienceConfig(featureRow?.config_json);
    const newReaction = {
      id: crypto.randomUUID().slice(0, 12),
      reaction_key: parsed.data.reaction_key,
      guest_name: parsed.data.guest_name,
      created_at: new Date().toISOString(),
    };

    let nextReactions = [newReaction, ...existing.reactions].slice(
      0,
      MAX_PREMIERE_REACTIONS
    );
    let nextConfig = { ...existing, reactions: nextReactions };

    // Keep safely inside PostgreSQL space_features.config_json 8192-byte constraint
    while (nextReactions.length > 1 && jsonByteSize(nextConfig) > 7400) {
      nextReactions = nextReactions.slice(0, -1);
      nextConfig = { ...existing, reactions: nextReactions };
    }

    const { error: saveErr } = await admin.from("space_features").upsert(
      {
        space_id: guard.space.id,
        owner_id: guard.space.owner_id,
        feature_key: "midnight_premiere",
        config_json: nextConfig as unknown as SpaceFeatureConfig,
      },
      { onConflict: "space_id,feature_key" }
    );

    if (saveErr) {
      return jsonError("Unable to save your reaction right now.", 500);
    }

    const option = PREMIERE_REACTION_OPTIONS.find(
      (o) => o.key === newReaction.reaction_key
    );
    await notifySpaceOwner({
      userId: guard.space.owner_id,
      edition: "new-year",
      featureKey: "midnight_premiere",
      title: "New Midnight Premiere reaction",
      body: `${newReaction.guest_name} reacted ${option?.emoji ?? "✨"} ${option?.label ?? ""} to your premiere.`,
    });

    return jsonOk({ ok: true, reaction: newReaction, reactions: nextReactions }, 201);
  } catch {
    return jsonError("Unable to save your reaction right now.", 503);
  }
}
