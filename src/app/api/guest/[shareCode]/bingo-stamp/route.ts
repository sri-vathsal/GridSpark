import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateGuestRequest } from "@/lib/guest-guard";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { bingoStampSubmissionSchema } from "@/lib/safety/moderation";
import { notifySpaceOwner } from "@/lib/spaces";

export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  const { shareCode } = await context.params;
  const parsed = await parseJsonBody(request, bingoStampSubmissionSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const guard = await validateGuestRequest({
    request,
    shareCode,
    scope: "guest:bingo_stamp",
    windowSeconds: 60,
    maxRequests: 10,
    expectedEdition: "new-year",
    requiredFeatureKey: "prediction_bingo",
    passcode: parsed.data.passcode,
    requirePasscode: true,
    requireAcceptingResponses: true,
  });

  if (!guard.ok) {
    return guard.response;
  }

  const admin = createSupabaseAdminClient();
  const { data: board, error: boardErr } = await admin
    .from("prediction_bingo_boards")
    .select("id")
    .eq("space_id", guard.space.id)
    .eq("owner_id", guard.space.owner_id)
    .maybeSingle();

  if (boardErr || !board) {
    return jsonError(
      "Prediction Bingo board has not been published yet.",
      404
    );
  }

  const { data: created, error } = await admin
    .from("prediction_bingo_stamps")
    .insert({
      board_id: board.id,
      owner_id: guard.space.owner_id,
      guest_alias: parsed.data.guest_alias,
      selected_indices: parsed.data.selected_indices,
      custom_prediction: parsed.data.custom_prediction ?? null,
    })
    .select("id, guest_alias, selected_indices, custom_prediction, created_at")
    .maybeSingle();

  if (error || !created) {
    return jsonError("Unable to submit your Bingo predictions.", 400);
  }

  await notifySpaceOwner({
    userId: guard.space.owner_id,
    edition: "new-year",
    featureKey: "prediction_bingo",
    title: "New 2027 Bingo stamp",
    body: `${parsed.data.guest_alias} stamped ${parsed.data.selected_indices.length} prediction(s) for your 2027.`,
  });

  return jsonOk({ ok: true, id: created.id, stamp: created }, 201);
}
