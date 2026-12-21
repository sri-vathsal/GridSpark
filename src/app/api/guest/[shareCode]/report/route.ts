import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateGuestRequest } from "@/lib/guest-guard";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { moderationGuestReportSchema } from "@/lib/safety/moderation";

export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  const { shareCode } = await context.params;
  const parsed = await parseJsonBody(request, moderationGuestReportSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const guard = await validateGuestRequest({
    request,
    shareCode,
    scope: "guest:report",
    windowSeconds: 300,
    maxRequests: 5,
    requirePasscode: false,
    requireAcceptingResponses: false,
  });

  if (!guard.ok) {
    return guard.response;
  }

  const admin = createSupabaseAdminClient();
  const { data: report, error } = await admin
    .from("moderation_reports")
    .insert({
      reporter_type: "guest",
      reporter_owner_id: null,
      space_id: guard.space.id,
      target_table: parsed.data.target_table,
      target_id: parsed.data.target_id,
      reason: parsed.data.reason,
      status: "open",
    })
    .select("id, created_at")
    .maybeSingle();

  if (error || !report) {
    return jsonError(
      "Could not submit moderation report for the selected page.",
      400
    );
  }

  return jsonOk({ ok: true, id: report.id }, 201);
}
