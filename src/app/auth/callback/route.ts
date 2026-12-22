import { NextResponse } from "next/server";
import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import { sanitizeInternalRedirect } from "@/lib/http";
import { ensureAuthenticatedProfile } from "@/lib/profiles";
import { seasonalEditionSchema, shareCodeSchema } from "@/lib/safety/moderation";
import { normalizeOAuthCallbackError } from "@/lib/auth-helpers";
import {
  ANON_VISIT_COOKIE_NAME,
  convertAnonymousVisitsForUser,
  recordLinkVisit,
} from "@/lib/visitors";

function buildErrorRedirectUrl(
  origin: string,
  errorCode: string,
  safeNext: string,
  editionHint?: string
): string {
  const params = new URLSearchParams();
  params.set("error", errorCode);
  if (safeNext !== "/dashboard") {
    params.set("next", safeNext);
  }
  if (editionHint) {
    params.set("edition", editionHint);
  }
  return `${origin}/auth/login?${params.toString()}`;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const oauthError = searchParams.get("error");
  const oauthErrorDesc = searchParams.get("error_description");
  const safeNext = sanitizeInternalRedirect(
    searchParams.get("next"),
    "/dashboard"
  );
  const parsedEdition = seasonalEditionSchema.safeParse(
    searchParams.get("edition") ?? ""
  );
  const editionHint = parsedEdition.success ? parsedEdition.data : undefined;

  if (oauthError) {
    const normalizedError = normalizeOAuthCallbackError(
      oauthError,
      oauthErrorDesc
    );
    return NextResponse.redirect(
      buildErrorRedirectUrl(origin, normalizedError, safeNext, editionHint)
    );
  }

  if (!code) {
    return NextResponse.redirect(
      buildErrorRedirectUrl(origin, "auth_callback_failed", safeNext, editionHint)
    );
  }

  const { url, anonKey } = getSupabasePublicEnv();
  if (!url || !anonKey) {
    return NextResponse.redirect(
      buildErrorRedirectUrl(origin, "auth_callback_failed", safeNext, editionHint)
    );
  }

  const cookieStore = await cookies();
  const pendingCookies: Parameters<SetAllCookies>[0] = [];

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: Parameters<SetAllCookies>[0]) {
        pendingCookies.push(...cookiesToSet);
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Ensure cookies still get attached directly onto the redirect response below.
        }
      },
    },
  }) as unknown as SupabaseClient<Database>;

  try {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) {
      const normalizedError = normalizeOAuthCallbackError(
        error?.code,
        error?.message
      );
      console.error("[auth/callback] exchangeCodeForSession failed:", normalizedError);
      return NextResponse.redirect(
        buildErrorRedirectUrl(origin, normalizedError, safeNext, editionHint)
      );
    }

    const profile = await ensureAuthenticatedProfile(
      supabase,
      data.user,
      editionHint
    );
    if (!profile) {
      console.warn("[auth/callback] Profile bootstrap returned null; proceeding to dashboard loader.");
    }

    // Automatically associate any prior anonymous shared/invite link visits with this account
    const rawAnonToken = cookieStore.get(ANON_VISIT_COOKIE_NAME)?.value ?? null;
    await convertAnonymousVisitsForUser(rawAnonToken, data.user.id);

    // Also record direct Try-Yours origin shareCode if carried in `next`
    try {
      const nextUrl = new URL(safeNext, "https://gridspark.local");
      const fromCode = nextUrl.searchParams.get("from");
      const parsedFrom = shareCodeSchema.safeParse(fromCode ?? "");
      if (parsedFrom.success) {
        await recordLinkVisit({
          sourceType: "share_link",
          sourceCode: parsedFrom.data,
          viewerUserId: data.user.id,
        });
      }
    } catch {
      // Non-blocking
    }

    const response = NextResponse.redirect(`${origin}${safeNext}`);
    for (const { name, value, options } of pendingCookies) {
      response.cookies.set(name, value, options);
    }
    return response;
  } catch (err) {
    console.error(
      "[auth/callback] Unexpected callback error:",
      err instanceof Error ? err.message : "unknown_error"
    );
    return NextResponse.redirect(
      buildErrorRedirectUrl(origin, "auth_callback_failed", safeNext, editionHint)
    );
  }
}
