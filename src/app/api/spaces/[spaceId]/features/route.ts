import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { spaceFeatureUpsertSchema } from "@/lib/safety/moderation";
import { getOwnerSpace, isFeatureAllowedForEdition } from "@/lib/spaces";

const uuidSchema = z.string().uuid();

export async function PUT(
  request: Request,
  context: { params: Promise<{ spaceId: string }> }
) {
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
  if (!space) {
    return jsonError("Space not found.", 404);
  }

  const parsed = await parseJsonBody(request, spaceFeatureUpsertSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  if (!isFeatureAllowedForEdition(space.edition, parsed.data.feature_key)) {
    return jsonError(
      "That feature does not belong to this space's seasonal edition.",
      400
    );
  }

  const { data: feature, error } = await session.supabase
    .from("space_features")
    .upsert(
      {
        space_id: space.id,
        owner_id: session.user.id,
        feature_key: parsed.data.feature_key,
        ...(parsed.data.is_enabled !== undefined
          ? { is_enabled: parsed.data.is_enabled }
          : {}),
        ...(parsed.data.custom_prompt !== undefined
          ? { custom_prompt: parsed.data.custom_prompt }
          : {}),
        ...(parsed.data.config_json !== undefined
          ? { config_json: parsed.data.config_json }
          : {}),
      },
      { onConflict: "space_id,feature_key" }
    )
    .select(
      "id, space_id, owner_id, feature_key, edition, is_enabled, custom_prompt, config_json, created_at, updated_at"
    )
    .maybeSingle();

  if (error || !feature) {
    return jsonError("Unable to save feature configuration.", 400);
  }

  return jsonOk({ feature });
}
