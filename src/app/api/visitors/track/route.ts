import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { shareCodeSchema } from "@/lib/safety/moderation";
import { consumeRateLimit, extractGuestIp } from "@/lib/rate-limit";
import { isAutomatedPreviewOrBot } from "@/lib/crawler";
import {
  ANON_VISIT_COOKIE_NAME,
  recordLinkVisit,
} from "@/lib/visitors";

const trackVisitorSchema = z
  .object({
    source_type: z.enum(["share_link", "invite_link"]),
    source_code: shareCodeSchema,
  })
  .strict();

export async function POST(request: Request) {
  try {
    // Skip automated preview bots / unfurlers
    if (isAutomatedPreviewOrBot(request.headers)) {
      return jsonOk({ tracked: false, reason: "preview_bot" });
    }

    const parsed = await parseJsonBody(request, trackVisitorSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const ip = extractGuestIp(request.headers);
    const rate = await consumeRateLimit({
      scope: "visitor:track",
      identifier: `${ip}:${parsed.data.source_type}`,
      windowSeconds: 300,
      maxRequests: 60,
    });
    if (!rate.allowed) {
      return jsonError("Too many requests.", 429);
    }

    const session = await getAuthenticatedSession();
    const cookieStore = await cookies();
    const rawAnonToken = cookieStore.get(ANON_VISIT_COOKIE_NAME)?.value ?? null;

    const result = await recordLinkVisit({
      sourceType: parsed.data.source_type,
      sourceCode: parsed.data.source_code,
      viewerUserId: session?.user.id ?? null,
      rawAnonToken,
    });

    if (!result.ok) {
      return jsonError("Link not found.", 404);
    }

    const response = NextResponse.json(
      { ok: true, tracked: true, authenticated: Boolean(session) },
      { status: 200 }
    );

    if (result.anonTokenToSet) {
      response.cookies.set(ANON_VISIT_COOKIE_NAME, result.anonTokenToSet, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 30, // 30 days
      });
    }

    return response;
  } catch {
    return jsonError("Unable to record visit right now.", 503);
  }
}
