import { validateGuestRequest } from "@/lib/guest-guard";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk } from "@/lib/http";
import { getPublicChristmasExperience } from "@/lib/christmas-features";

export async function GET(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  try {
    const { shareCode } = await context.params;
    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: "guest:gifts:read",
      windowSeconds: 60,
      maxRequests: 40,
      expectedEdition: "christmas",
      requirePasscode: false,
      requireAcceptingResponses: false,
    });
    if (!guard.ok) return guard.response;

    const session = await getAuthenticatedSession();
    const viewerUserId = session?.user.id ?? null;

    const exp = await getPublicChristmasExperience(
      guard.space.id,
      guard.space.owner_id,
      viewerUserId
    );

    return jsonOk({
      gifts: exp.gifts.map((g) => ({ ...g, is_sender: false })),
      serverNow: exp.serverNow,
      migrationPending: false,
    });
  } catch {
    return jsonError("Unable to load Christmas gifts right now.", 503);
  }
}

export async function POST() {
  return jsonError("Only the workspace owner can create and send gifts.", 403);
}
