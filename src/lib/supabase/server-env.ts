import "server-only";
import { getSupabasePublicEnv } from "./env";

const HEX_64_REGEX = /^[0-9a-f]{64}$/i;

export interface SupabaseServerEnv {
  url: string;
  serviceRoleKey: string;
  guestRateLimitSalt: string;
}

/**
 * Validates and returns server-only Supabase & rate-limit credentials.
 * Guarded by `import "server-only"` so it cannot enter client bundles.
 */
export function getSupabaseServerEnv(): SupabaseServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("Server-only Supabase credentials cannot be accessed in the browser.");
  }

  const { url } = getSupabasePublicEnv();
  if (!url) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL environment variable for server client."
    );
  }

  const rawServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (rawServiceRoleKey.length === 0) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY environment variable.");
  }

  const rawSalt = process.env.GUEST_RATE_LIMIT_SALT?.trim() ?? "";
  if (!HEX_64_REGEX.test(rawSalt)) {
    throw new Error(
      "Invalid GUEST_RATE_LIMIT_SALT: expected a 64-character hexadecimal string (32 random bytes)."
    );
  }

  return {
    url,
    serviceRoleKey: rawServiceRoleKey,
    guestRateLimitSalt: rawSalt.toLowerCase(),
  };
}
