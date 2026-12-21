import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateGuestRequest } from "@/lib/guest-guard";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { wrappedContributionSchema } from "@/lib/safety/moderation";
import { notifySpaceOwner } from "@/lib/spaces";

export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  const { shareCode } = await context.params;
  const parsed = await parseJsonBody(request, wrappedContributionSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const guard = await validateGuestRequest({
    request,
    shareCode,
    scope: "guest:wrapped",
    windowSeconds: 60,
    maxRequests: 10,
    expectedEdition: "new-year",
    requiredFeatureKey: "wrapped_2026",
    passcode: parsed.data.passcode,
    requirePasscode: true,
    requireAcceptingResponses: true,
  });

  if (!guard.ok) {
    return guard.response;
  }

  const admin = createSupabaseAdminClient();
  const { data: created, error } = await admin
    .from("wrapped_contributions")
    .insert({
      space_id: guard.space.id,
      owner_id: guard.space.owner_id,
      edition: "new-year",
      contributor_alias: parsed.data.contributor_alias,
      core_memory: parsed.data.core_memory,
      one_word: parsed.data.one_word,
      song_or_vibe: parsed.data.song_or_vibe,
    })
    .select("id, created_at")
    .maybeSingle();

  if (error || !created) {
    return jsonError("Unable to save your 2026 Wrapped memory.", 400);
  }

  await notifySpaceOwner({
    userId: guard.space.owner_id,
    edition: "new-year",
    featureKey: "wrapped_2026",
    title: "New 2026 Wrapped card",
    body: `${parsed.data.contributor_alias} added a 2026 memory to your Wrapped.`,
  });

  return jsonOk({ ok: true, id: created.id }, 201);
}
