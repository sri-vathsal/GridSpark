import { NextResponse } from "next/server";
import type { ZodType } from "zod";
import {
  christmasFeatureKeySchema,
  newYearFeatureKeySchema,
  seasonalEditionSchema,
} from "@/lib/safety/moderation";

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function jsonError(
  error: string,
  status: number,
  extra?: Record<string, unknown>
): NextResponse {
  return NextResponse.json(
    extra ? { error, ...extra } : { error },
    { status }
  );
}

const MAX_JSON_BODY_BYTES = 256 * 1024; // 256 KB guard against oversized JSON payloads

export async function parseJsonBody<T>(
  request: Request,
  schema: ZodType<T>,
  maxBytes: number = MAX_JSON_BODY_BYTES
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      return {
        ok: false,
        response: jsonError("Request payload is too large.", 413),
      };
    }
  }

  let raw: unknown;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      return {
        ok: false,
        response: jsonError("Request payload is too large.", 413),
      };
    }
    raw = JSON.parse(text);
  } catch {
    return {
      ok: false,
      response: jsonError("Invalid JSON request body.", 400),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      response: jsonError(
        firstIssue?.message ?? "Invalid request payload.",
        400
      ),
    };
  }

  return { ok: true, data: parsed.data };
}

/**
 * Validates that a redirect target is strictly an internal relative path
 * (blocks protocol-relative `//`, backslashes, and external URLs).
 */
export function sanitizeInternalRedirect(
  rawNext: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!rawNext) {
    return fallback;
  }

  const candidate = rawNext.trim();
  if (
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(candidate)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(candidate, "https://dear2027.local");
    if (parsed.origin !== "https://dear2027.local") {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function buildDashboardDestination(
  edition?: string | null,
  feature?: string | null
): string {
  const parsedEdition = seasonalEditionSchema.safeParse(edition ?? "");
  if (!parsedEdition.success) {
    return "/dashboard";
  }

  const params = new URLSearchParams();
  params.set("edition", parsedEdition.data);

  if (feature) {
    const featureOk =
      parsedEdition.data === "christmas"
        ? christmasFeatureKeySchema.safeParse(feature).success
        : newYearFeatureKeySchema.safeParse(feature).success;
    if (featureOk) {
      params.set("feature", feature);
    }
  }

  return `/dashboard?${params.toString()}`;
}
