import { createSupabaseServerClient } from "@/lib/supabase/server";
import { validateGuestRequest } from "@/lib/guest-guard";
import { jsonOk, parseJsonBody } from "@/lib/http";
import { unboxingOpenTrackSchema } from "@/lib/safety/moderation";
import { recordGenuineUnboxingOpen } from "@/lib/christmas-features";

export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  try {
    const { shareCode } = await context.params;
    const parsed = await parseJsonBody(request, unboxingOpenTrackSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: "guest:christmas:unboxing_open",
      windowSeconds: 60,
      maxRequests: 20,
      expectedEdition: "christmas",
      requiredFeatureKey: "christmas_unboxing",
      passcode: parsed.data.passcode,
      requirePasscode: true,
      requireAcceptingResponses: false,
    });

    if (!guard.ok) {
      return guard.response;
    }

    let viewerUserId: string | null = null;
    try {
      const supabase = await createSupabaseServerClient();
      if (supabase) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        viewerUserId = user?.id ?? null;
      }
    } catch {
      viewerUserId = null;
    }

    const result = await recordGenuineUnboxingOpen({
      spaceId: guard.space.id,
      ownerId: guard.space.owner_id,
      shareCode: guard.space.share_code,
      linkToken: parsed.data.link_token,
      headers: request.headers,
      viewerUserId,
    });

    return jsonOk({ ok: true, recorded: result.recorded });
  } catch {
    return jsonOk({ ok: true, recorded: false });
  }
}
