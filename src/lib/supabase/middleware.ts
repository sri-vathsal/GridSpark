import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { getSupabasePublicEnv } from "./env";

function normalizeMiddlewareOAuthError(
  errorCode?: string | null,
  errorDescription?: string | null
): string {
  const combined = `${errorCode ?? ""} ${errorDescription ?? ""}`.toLowerCase();
  if (
    combined.includes("access_denied") ||
    combined.includes("cancelled") ||
    combined.includes("canceled")
  ) {
    return "oauth_cancelled";
  }
  if (
    combined.includes("provider is not enabled") ||
    combined.includes("unsupported provider")
  ) {
    return "oauth_provider_disabled";
  }
  if (
    combined.includes("code verifier") ||
    combined.includes("code_verifier") ||
    combined.includes("pkce")
  ) {
    return "oauth_pkce_missing";
  }
  if (
    combined.includes("identity") ||
    combined.includes("email_exists") ||
    combined.includes("already registered") ||
    combined.includes("link")
  ) {
    return "oauth_account_conflict";
  }
  return "auth_callback_failed";
}

export async function updateSupabaseSession(request: NextRequest) {
  const { pathname, searchParams, origin } = request.nextUrl;

  // Handle OAuth fallback if Supabase Site URL routes `?code=` or `?error=` to `/`
  if (pathname === "/") {
    const fallbackCode = searchParams.get("code");
    if (fallbackCode) {
      const callbackUrl = new URL("/auth/callback", origin);
      callbackUrl.searchParams.set("code", fallbackCode);
      const nextParam = searchParams.get("next");
      if (nextParam) callbackUrl.searchParams.set("next", nextParam);
      const editionParam = searchParams.get("edition");
      if (editionParam) callbackUrl.searchParams.set("edition", editionParam);
      return NextResponse.redirect(callbackUrl);
    }
    const fallbackError = searchParams.get("error");
    if (fallbackError) {
      const loginUrl = new URL("/auth/login", origin);
      loginUrl.searchParams.set(
        "error",
        normalizeMiddlewareOAuthError(
          fallbackError,
          searchParams.get("error_description")
        )
      );
      return NextResponse.redirect(loginUrl);
    }
  }

  let response = NextResponse.next({ request });

  // Skip middleware getUser() on /auth/callback and cookie-less unauthenticated requests
  if (pathname.startsWith("/auth/callback")) {
    return response;
  }

  const hasSupabaseAuthCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith("sb-"));
  if (!hasSupabaseAuthCookie) {
    return response;
  }

  const { url, anonKey } = getSupabasePublicEnv();
  if (!url || !anonKey) {
    return response;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Parameters<SetAllCookies>[0]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  }) as unknown as SupabaseClient<Database>;

  try {
    await supabase.auth.getUser();
  } catch {
    // Do not block route delivery if transient session check fails.
  }
  return response;
}
