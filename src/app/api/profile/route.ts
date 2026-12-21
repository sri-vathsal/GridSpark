import { getAuthenticatedSession, toDomainProfile } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { profileUpdateSchema } from "@/lib/safety/moderation";

export async function GET() {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  return jsonOk({ profile: toDomainProfile(session.profile) });
}

export async function PATCH(request: Request) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const parsed = await parseJsonBody(request, profileUpdateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  if (Object.keys(parsed.data).length === 0) {
    return jsonError("No profile fields provided to update.", 400);
  }

  const { data: updated, error } = await session.supabase
    .from("profiles")
    .update(parsed.data)
    .eq("id", session.user.id)
    .select(
      "id, username, display_name, avatar_url, student_tag, preferred_edition, is_premium, created_at, updated_at"
    )
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return jsonError("That username is already taken.", 409);
    }
    return jsonError("Unable to update profile right now.", 400);
  }

  if (!updated) {
    return jsonError("Profile not found.", 404);
  }

  return jsonOk({ profile: toDomainProfile(updated) });
}
