import "server-only";
import { createHash } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServerEnv } from "@/lib/supabase/server-env";

export type RateLimitStatus = "allowed" | "rate_limited" | "error";

export interface RateLimitCheckInput {
  /** Logical action bucket (e.g. "guest:christmas", "guest:report"). */
  scope: string;
  /** Caller identifier (e.g. normalized IP or shareCode+IP); never stored raw. */
  identifier: string;
  /** Rolling window duration in seconds (1..86400). */
  windowSeconds: number;
  /** Max requests permitted per window (1..1000). */
  maxRequests: number;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  status: RateLimitStatus;
  currentCount: number;
  retryAfterSeconds: number;
}

/**
 * Extracts a normalized caller IP from Next.js request headers.
 * Never persisted or logged in plaintext.
 */
export function extractGuestIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const firstHop = forwarded.split(",")[0]?.trim();
    if (firstHop) {
      return firstHop.slice(0, 128);
    }
  }

  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp.slice(0, 128);
  }

  const cfIp = headers.get("cf-connecting-ip")?.trim();
  if (cfIp) {
    return cfIp.slice(0, 128);
  }

  return "unknown";
}

/**
 * Produces the 64-char lowercase SHA-256 hex digest expected by PostgreSQL
 * (`key_hash ~ '^[a-f0-9]{64}$'`).
 */
export function hashRateLimitKey(
  scope: string,
  identifier: string,
  salt: string
): string {
  const cleanScope = scope.trim();
  const cleanId = identifier.trim();
  if (!cleanScope || !cleanId) {
    throw new Error("Rate limit scope and identifier must be non-empty.");
  }

  return createHash("sha256")
    .update(`${salt}:${cleanScope}:${cleanId}`, "utf8")
    .digest("hex");
}

/**
 * Atomically checks and increments the Postgres rate-limit counter.
 * Fails closed (`allowed: false`) on invalid inputs or backend errors.
 */
export async function consumeRateLimit(
  input: RateLimitCheckInput
): Promise<RateLimitCheckResult> {
  const cleanScope = input.scope.trim();
  const cleanId = input.identifier.trim();

  if (
    cleanScope.length === 0 ||
    cleanId.length === 0 ||
    !Number.isInteger(input.windowSeconds) ||
    input.windowSeconds < 1 ||
    input.windowSeconds > 86400 ||
    !Number.isInteger(input.maxRequests) ||
    input.maxRequests < 1 ||
    input.maxRequests > 1000
  ) {
    return {
      allowed: false,
      status: "error",
      currentCount: 0,
      retryAfterSeconds: 60,
    };
  }

  try {
    const { guestRateLimitSalt } = getSupabaseServerEnv();
    const keyHash = hashRateLimitKey(cleanScope, cleanId, guestRateLimitSalt);

    const supabaseAdmin = createSupabaseAdminClient();
    const { data, error } = await supabaseAdmin.rpc(
      "check_and_increment_rate_limit",
      {
        p_key_hash: keyHash,
        p_window_seconds: input.windowSeconds,
        p_max_requests: input.maxRequests,
      }
    );

    if (error || !Array.isArray(data) || data.length === 0) {
      return {
        allowed: false,
        status: "error",
        currentCount: 0,
        retryAfterSeconds: 60,
      };
    }

    const row = data[0];
    if (
      typeof row?.allowed !== "boolean" ||
      typeof row.current_count !== "number" ||
      typeof row.retry_after_seconds !== "number"
    ) {
      return {
        allowed: false,
        status: "error",
        currentCount: 0,
        retryAfterSeconds: 60,
      };
    }

    return {
      allowed: row.allowed,
      status: row.allowed ? "allowed" : "rate_limited",
      currentCount: row.current_count,
      retryAfterSeconds: Math.max(0, row.retry_after_seconds),
    };
  } catch {
    return {
      allowed: false,
      status: "error",
      currentCount: 0,
      retryAfterSeconds: 60,
    };
  }
}
