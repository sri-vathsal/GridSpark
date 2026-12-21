import { sanitizeInternalRedirect } from "@/lib/http";
import { seasonalEditionSchema } from "@/lib/safety/moderation";

export type AuthCallbackErrorCode =
  | "oauth_cancelled"
  | "oauth_provider_disabled"
  | "oauth_account_conflict"
  | "oauth_pkce_missing"
  | "auth_callback_failed";

export function buildAuthCallbackUrl(
  origin: string,
  rawNext?: string | null,
  rawEdition?: string | null
): string {
  const safeNext = sanitizeInternalRedirect(rawNext, "/dashboard");
  const params = new URLSearchParams();
  params.set("next", safeNext);

  const parsedEdition = seasonalEditionSchema.safeParse(rawEdition ?? "");
  if (parsedEdition.success) {
    params.set("edition", parsedEdition.data);
  }

  return `${origin}/auth/callback?${params.toString()}`;
}

export function normalizeOAuthCallbackError(
  errorCode?: string | null,
  errorDescription?: string | null
): AuthCallbackErrorCode {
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

export function getFriendlyAuthErrorMessage(
  errorCode?: string | null
): string | null {
  switch (errorCode) {
    case "oauth_cancelled":
      return "Google sign-in was cancelled before finishing. You can try again anytime.";
    case "oauth_provider_disabled":
      return "Google sign-in is not enabled on this Supabase project yet. Enable the Google provider in Supabase Auth settings, or use email sign-in below.";
    case "oauth_pkce_missing":
      return "Your sign-in browser state did not match the callback host. Please open http://localhost:3000/auth/login directly and try Google sign-in again.";
    case "oauth_account_conflict":
      return "We could not link that Google account automatically. Try signing in with the email method you used originally.";
    case "auth_callback_failed":
      return "Your sign-in session expired or could not be verified. Please try signing in again.";
    default:
      return null;
  }
}

export function formatGoogleOAuthStartError(rawMessage?: string | null): string {
  const msg = (rawMessage ?? "").toLowerCase();
  if (
    msg.includes("provider is not enabled") ||
    msg.includes("unsupported provider")
  ) {
    return "Google sign-in is not enabled in the Supabase Dashboard yet. Enable Google under Authentication → Providers, or sign in with email below.";
  }
  if (msg.includes("network") || msg.includes("fetch")) {
    return "Could not reach the authentication service. Please check your connection and try again.";
  }
  return "Unable to start Google sign-in right now. Please try again.";
}
