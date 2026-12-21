import "server-only";
import { NextResponse } from "next/server";
import type { FeatureKey, SeasonalEdition } from "@/types/domain";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifySpacePasscode } from "@/lib/passcode";
import { consumeRateLimit, extractGuestIp } from "@/lib/rate-limit";
import { shareCodeSchema } from "@/lib/safety/moderation";
import { jsonError } from "@/lib/http";

export interface ValidatedGuestSpace {
  id: string;
  owner_id: string;
  edition: SeasonalEdition;
  share_code: string;
  accepting_responses: boolean;
}

export async function validateGuestRequest(options: {
  request: Request;
  shareCode: string;
  scope: string;
  windowSeconds?: number;
  maxRequests?: number;
  expectedEdition?: SeasonalEdition;
  requiredFeatureKey?: FeatureKey;
  passcode?: string;
  requirePasscode?: boolean;
  requireAcceptingResponses?: boolean;
}): Promise<
  | { ok: true; space: ValidatedGuestSpace }
  | { ok: false; response: NextResponse }
> {
  const parsedCode = shareCodeSchema.safeParse(options.shareCode);
  if (!parsedCode.success) {
    return { ok: false, response: jsonError("Invalid share link.", 404) };
  }

  const guestIp = extractGuestIp(options.request.headers);
  const admin = createSupabaseAdminClient();

  // Execute rate limiting and space lookup in parallel to eliminate sequential round-trip latency;
  // rate-limit failure/429 is still checked and returned before exposing any space details.
  const [rateResult, spaceRes] = await Promise.all([
    consumeRateLimit({
      scope: options.scope,
      identifier: `${guestIp}:${parsedCode.data}`,
      windowSeconds: options.windowSeconds ?? 60,
      maxRequests: options.maxRequests ?? 10,
    }),
    admin
      .from("user_spaces")
      .select(
        "id, owner_id, edition, share_code, passcode_hash, accepting_responses"
      )
      .eq("share_code", parsedCode.data)
      .maybeSingle(),
  ]);

  if (!rateResult.allowed) {
    if (rateResult.status === "rate_limited") {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: "Too many submissions. Please wait a moment and try again.",
            retryAfterSeconds: rateResult.retryAfterSeconds,
          },
          {
            status: 429,
            headers: {
              "Retry-After": String(rateResult.retryAfterSeconds),
            },
          }
        ),
      };
    }

    return {
      ok: false,
      response: jsonError(
        "Submissions are temporarily unavailable. Please try again shortly.",
        503
      ),
    };
  }

  const { data: space, error } = spaceRes;

  if (error || !space) {
    return { ok: false, response: jsonError("Share page not found.", 404) };
  }

  if (options.expectedEdition && space.edition !== options.expectedEdition) {
    return {
      ok: false,
      response: jsonError(
        "This submission does not match the page edition.",
        400
      ),
    };
  }

  if (options.requireAcceptingResponses !== false && !space.accepting_responses) {
    return {
      ok: false,
      response: jsonError(
        "This page is not currently accepting new responses.",
        403
      ),
    };
  }

  if (options.requirePasscode !== false) {
    const passcodeOk = verifySpacePasscode(
      options.passcode,
      space.passcode_hash
    );
    if (!passcodeOk) {
      return {
        ok: false,
        response: jsonError(
          "A valid friend-group passcode is required.",
          403,
          { passcodeRequired: true }
        ),
      };
    }
  }

  if (options.requiredFeatureKey) {
    const { data: feature } = await admin
      .from("space_features")
      .select("is_enabled")
      .eq("space_id", space.id)
      .eq("owner_id", space.owner_id)
      .eq("feature_key", options.requiredFeatureKey)
      .maybeSingle();

    if (feature && !feature.is_enabled) {
      return {
        ok: false,
        response: jsonError(
          "This feature has been turned off by the page owner.",
          403
        ),
      };
    }
  }

  return {
    ok: true,
    space: {
      id: space.id,
      owner_id: space.owner_id,
      edition: space.edition,
      share_code: space.share_code,
      accepting_responses: space.accepting_responses,
    },
  };
}
