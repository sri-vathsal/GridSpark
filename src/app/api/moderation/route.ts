import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { consumeRateLimit } from "@/lib/rate-limit";
import { moderationOwnerReportSchema } from "@/lib/safety/moderation";

export async function GET() {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { data: reports, error } = await session.supabase
    .from("moderation_reports")
    .select(
      "id, reporter_type, reporter_owner_id, space_id, target_table, target_id, reason, status, created_at"
    )
    .eq("reporter_owner_id", session.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return jsonError("Unable to load moderation reports.", 500);
  }

  return jsonOk({ reports: reports ?? [] });
}

export async function POST(request: Request) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const rateResult = await consumeRateLimit({
    scope: "owner:moderation_report",
    identifier: session.user.id,
    windowSeconds: 300,
    maxRequests: 20,
  });

  if (!rateResult.allowed) {
    return jsonError(
      rateResult.status === "rate_limited"
        ? "Too many moderation reports submitted. Please wait a moment."
        : "Moderation reporting is temporarily unavailable.",
      rateResult.status === "rate_limited" ? 429 : 503
    );
  }

  const parsed = await parseJsonBody(request, moderationOwnerReportSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  // Strictly omit `space_id` and `status`: authenticated column grant only permits
  // (reporter_type, reporter_owner_id, target_table, target_id, reason).
  const { data: report, error } = await session.supabase
    .from("moderation_reports")
    .insert({
      reporter_type: "owner",
      reporter_owner_id: session.user.id,
      target_table: parsed.data.target_table,
      target_id: parsed.data.target_id,
      reason: parsed.data.reason,
    })
    .select(
      "id, reporter_type, reporter_owner_id, space_id, target_table, target_id, reason, status, created_at"
    )
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return jsonError("You have already reported this item.", 409);
    }
    if (error.code === "42501") {
      return jsonError(
        "You can only report submissions inside your own space.",
        403
      );
    }
    return jsonError("Unable to submit moderation report.", 400);
  }

  if (!report) {
    return jsonError("Unable to submit moderation report.", 400);
  }

  return jsonOk({ report }, 201);
}
