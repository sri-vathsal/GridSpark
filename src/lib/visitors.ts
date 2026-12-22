import "server-only";
import { randomBytes } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hashRateLimitKey } from "@/lib/rate-limit";
import { getSupabaseServerEnv } from "@/lib/supabase/server-env";
import { shareCodeSchema } from "@/lib/safety/moderation";
import type { SeasonalEdition } from "@/types/domain";

export const ANON_VISIT_COOKIE_NAME = "gs_anon_visit";

export type VisitorSourceType = "share_link" | "invite_link";

export type DiscoveredVisitorStatus =
  | "Friend"
  | "Workspace Created"
  | "Joined GridSpark"
  | "Visited";

export interface DiscoveredVisitorSummary {
  visitorRecordId: string;
  visitorUserId: string;
  profile: {
    id: string;
    username: string;
    display_name: string;
    avatar_url: string | null;
  };
  status: DiscoveredVisitorStatus;
  sourceType: VisitorSourceType;
  edition: SeasonalEdition | null;
  visitCount: number;
  firstVisitedAt: string;
  lastVisitedAt: string;
  friendshipId: string | null;
  christmasShareCode: string | null;
  christmasHasPasscode: boolean;
  newYearShareCode: string | null;
  newYearHasPasscode: boolean;
}

export interface AnonymousVisitorSummary {
  anonRecordId: string;
  label: string;
  sourceType: VisitorSourceType;
  sourceLabel: string;
  edition: SeasonalEdition | null;
  visitCount: number;
  firstVisitedAt: string;
  lastVisitedAt: string;
  signedInLater: boolean;
}

function isMissing0015Error(
  err: { code?: string; message?: string } | null | undefined
): boolean {
  if (!err) return false;
  if (err.code === "42P01" || err.code === "42883" || err.code === "PGRST205") {
    return true;
  }
  const msg = (err.message ?? "").toLowerCase();
  return (
    msg.includes("link_visitors") ||
    msg.includes("anonymous_link_visits") ||
    msg.includes("record_authenticated_link_visit") ||
    msg.includes("record_anonymous_link_visit")
  );
}

export function hashAnonVisitToken(rawToken: string): string {
  const { guestRateLimitSalt } = getSupabaseServerEnv();
  return hashRateLimitKey("anon_visit", rawToken, guestRateLimitSalt);
}

export function generateAnonVisitToken(): string {
  return randomBytes(24).toString("base64url");
}

async function resolveLinkOwner(
  sourceType: VisitorSourceType,
  sourceCode: string
): Promise<{
  ownerId: string;
  spaceId: string | null;
  edition: SeasonalEdition | null;
} | null> {
  const parsed = shareCodeSchema.safeParse(sourceCode);
  if (!parsed.success) return null;

  const admin = createSupabaseAdminClient();

  if (sourceType === "share_link") {
    const { data: space } = await admin
      .from("user_spaces")
      .select("id, owner_id, edition")
      .eq("share_code", parsed.data)
      .maybeSingle();

    if (!space) return null;
    return {
      ownerId: space.owner_id,
      spaceId: space.id,
      edition: space.edition as SeasonalEdition,
    };
  }

  const { data: invite } = await (admin as unknown as {
    from: (t: string) => {
      select: (cols: string) => {
        eq: (c: string, v: string) => {
          eq: (c2: string, v2: boolean) => {
            maybeSingle: () => Promise<{
              data: { user_id: string; is_active: boolean } | null;
            }>;
          };
        };
      };
    };
  })
    .from("personal_invite_codes")
    .select("user_id, is_active")
    .eq("invite_code", parsed.data)
    .eq("is_active", true)
    .maybeSingle();

  if (!invite) return null;
  return {
    ownerId: invite.user_id,
    spaceId: null,
    edition: null,
  };
}

/**
 * Records either an authenticated visit (directly in `link_visitors`) or
 * an anonymous hashed-token visit (in `anonymous_link_visits`) without
 * blocking or exposing private owner data.
 */
export async function recordLinkVisit(input: {
  sourceType: VisitorSourceType;
  sourceCode: string;
  viewerUserId?: string | null;
  rawAnonToken?: string | null;
}): Promise<{ ok: boolean; anonTokenToSet?: string }> {
  const resolved = await resolveLinkOwner(input.sourceType, input.sourceCode);
  if (!resolved) {
    return { ok: false };
  }

  const admin = createSupabaseAdminClient() as unknown as {
    rpc: (
      fn: string,
      params: Record<string, unknown>
    ) => Promise<{ error: { code?: string; message?: string } | null }>;
  };

  if (input.viewerUserId) {
    if (input.viewerUserId === resolved.ownerId) {
      return { ok: true };
    }
    await admin.rpc("record_authenticated_link_visit", {
      p_owner_id: resolved.ownerId,
      p_visitor_user_id: input.viewerUserId,
      p_source_type: input.sourceType,
      p_source_code: input.sourceCode,
      p_source_space_id: resolved.spaceId,
      p_edition: resolved.edition,
      p_first_visited_at: null,
    });
    return { ok: true };
  }

  const existingToken = input.rawAnonToken?.trim();
  const tokenToUse =
    existingToken && existingToken.length >= 16 && existingToken.length <= 128
      ? existingToken
      : generateAnonVisitToken();

  const tokenHash = hashAnonVisitToken(tokenToUse);
  await admin.rpc("record_anonymous_link_visit", {
    p_owner_id: resolved.ownerId,
    p_anon_token_hash: tokenHash,
    p_source_type: input.sourceType,
    p_source_code: input.sourceCode,
    p_source_space_id: resolved.spaceId,
    p_edition: resolved.edition,
  });

  return {
    ok: true,
    anonTokenToSet: existingToken === tokenToUse ? undefined : tokenToUse,
  };
}

/**
 * Converts any prior anonymous link visits associated with `rawAnonToken`
 * into authenticated `link_visitors` entries for `authenticatedUserId`,
 * preserving original `first_visited_at` timestamps.
 */
export async function convertAnonymousVisitsForUser(
  rawAnonToken: string | null | undefined,
  authenticatedUserId: string
): Promise<void> {
  const clean = rawAnonToken?.trim();
  if (!clean || clean.length < 16 || clean.length > 128) return;

  try {
    const tokenHash = hashAnonVisitToken(clean);
    const admin = createSupabaseAdminClient() as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          eq: (c: string, v: string) => {
            is: (c2: string, v2: null) => Promise<{
              data: Array<{
                id: string;
                owner_id: string;
                source_type: VisitorSourceType;
                source_code: string;
                source_space_id: string | null;
                edition: SeasonalEdition | null;
                first_visited_at: string;
              }> | null;
              error: { code?: string; message?: string } | null;
            }>;
          };
        };
        update: (p: Record<string, unknown>) => {
          eq: (c: string, v: string) => Promise<{ error: unknown }>;
        };
      };
      rpc: (
        fn: string,
        params: Record<string, unknown>
      ) => Promise<{ error: { code?: string; message?: string } | null }>;
    };

    const { data: anonRows, error } = await admin
      .from("anonymous_link_visits")
      .select(
        "id, owner_id, source_type, source_code, source_space_id, edition, first_visited_at"
      )
      .eq("anon_token_hash", tokenHash)
      .is("converted_user_id", null);

    if (error || !anonRows || anonRows.length === 0) return;

    const nowIso = new Date().toISOString();
    for (const row of anonRows) {
      if (row.owner_id !== authenticatedUserId) {
        await admin.rpc("record_authenticated_link_visit", {
          p_owner_id: row.owner_id,
          p_visitor_user_id: authenticatedUserId,
          p_source_type: row.source_type,
          p_source_code: row.source_code,
          p_source_space_id: row.source_space_id,
          p_edition: row.edition,
          p_first_visited_at: row.first_visited_at,
        });
      }
      await admin
        .from("anonymous_link_visits")
        .update({
          converted_user_id: authenticatedUserId,
          converted_at: nowIso,
        })
        .eq("id", row.id);
    }
  } catch {
    // Non-blocking during auth callback
  }
}

/**
 * Lists all authenticated users who opened any of `ownerId`'s shared or
 * invite links, enriched with profile avatar/name, visit dates, friendship
 * status, and shareable Christmas/New Year workspace availability.
 */
export async function listDiscoveredVisitorsForOwner(ownerId: string): Promise<{
  visitors: DiscoveredVisitorSummary[];
  migrationMissing: boolean;
}> {
  const admin = createSupabaseAdminClient();
  const db = admin as unknown as {
    from: (t: string) => {
      select: (cols: string) => {
        eq: (c: string, v: string) => {
          order: (col: string, opts: { ascending: boolean }) => {
            limit: (n: number) => Promise<{
              data: Array<{
                id: string;
                owner_id: string;
                visitor_user_id: string;
                source_type: VisitorSourceType;
                source_code: string;
                edition: SeasonalEdition | null;
                visit_count: number;
                first_visited_at: string;
                last_visited_at: string;
              }> | null;
              error: { code?: string; message?: string } | null;
            }>;
          };
        };
      };
    };
  };

  const { data: rows, error } = await db
    .from("link_visitors")
    .select(
      "id, owner_id, visitor_user_id, source_type, source_code, edition, visit_count, first_visited_at, last_visited_at"
    )
    .eq("owner_id", ownerId)
    .order("last_visited_at", { ascending: false })
    .limit(200);

  if (isMissing0015Error(error)) {
    return { visitors: [], migrationMissing: true };
  }
  if (!rows || rows.length === 0) {
    return { visitors: [], migrationMissing: false };
  }

  const visitorIds = Array.from(new Set(rows.map((r) => r.visitor_user_id)));

  const [profilesRes, spacesRes, friendshipsRes] = await Promise.all([
    admin
      .from("profiles")
      .select("id, username, display_name, avatar_url")
      .in("id", visitorIds),
    (admin as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          in: (c: string, vals: string[]) => {
            is: (c2: string, v2: null) => {
              order: (col: string, opts: { ascending: boolean }) => Promise<{
                data: Array<{
                  owner_id: string;
                  edition: SeasonalEdition;
                  share_code: string;
                  passcode_hash: string | null;
                }> | null;
              }>;
            };
          };
        };
      };
    })
      .from("user_spaces")
      .select("owner_id, edition, share_code, passcode_hash")
      .in("owner_id", visitorIds)
      .is("friendship_id", null)
      .order("created_at", { ascending: false }),
    (admin as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          or: (expr: string) => Promise<{
            data: Array<{
              id: string;
              owner_id: string;
              friend_id: string;
              status: string;
            }> | null;
          }>;
        };
      };
    })
      .from("friendships")
      .select("id, owner_id, friend_id, status")
      .or(`owner_id.eq.${ownerId},friend_id.eq.${ownerId}`),
  ]);

  const profileMap = new Map<
    string,
    { id: string; username: string; display_name: string; avatar_url: string | null }
  >();
  for (const p of profilesRes.data ?? []) {
    profileMap.set(p.id, p);
  }

  const xmasSpaceByOwner = new Map<
    string,
    { share_code: string; has_passcode: boolean }
  >();
  const nySpaceByOwner = new Map<
    string,
    { share_code: string; has_passcode: boolean }
  >();
  for (const s of spacesRes.data ?? []) {
    if (s.edition === "christmas" && !xmasSpaceByOwner.has(s.owner_id)) {
      xmasSpaceByOwner.set(s.owner_id, {
        share_code: s.share_code,
        has_passcode: Boolean(s.passcode_hash),
      });
    } else if (s.edition === "new-year" && !nySpaceByOwner.has(s.owner_id)) {
      nySpaceByOwner.set(s.owner_id, {
        share_code: s.share_code,
        has_passcode: Boolean(s.passcode_hash),
      });
    }
  }

  const friendshipByOtherUser = new Map<
    string,
    { id: string; status: string }
  >();
  for (const f of friendshipsRes.data ?? []) {
    const otherId = f.owner_id === ownerId ? f.friend_id : f.owner_id;
    friendshipByOtherUser.set(otherId, { id: f.id, status: f.status });
  }

  const visitors: DiscoveredVisitorSummary[] = rows.map((r) => {
    const xmas = xmasSpaceByOwner.get(r.visitor_user_id) ?? null;
    const ny = nySpaceByOwner.get(r.visitor_user_id) ?? null;
    const friendship = friendshipByOtherUser.get(r.visitor_user_id) ?? null;

    let status: DiscoveredVisitorStatus = "Visited";
    if (friendship && friendship.status === "accepted") {
      status = "Friend";
    } else if (xmas || ny) {
      status = "Workspace Created";
    } else if (r.source_type === "invite_link") {
      status = "Joined GridSpark";
    } else {
      status = "Visited";
    }

    return {
      visitorRecordId: r.id,
      visitorUserId: r.visitor_user_id,
      profile: profileMap.get(r.visitor_user_id) ?? {
        id: r.visitor_user_id,
        username: "gridspark_friend",
        display_name: "GridSpark Visitor",
        avatar_url: null,
      },
      status,
      sourceType: r.source_type,
      edition: r.edition,
      visitCount: r.visit_count,
      firstVisitedAt: r.first_visited_at,
      lastVisitedAt: r.last_visited_at,
      friendshipId: friendship?.id ?? null,
      christmasShareCode: xmas?.share_code ?? null,
      christmasHasPasscode: xmas?.has_passcode ?? false,
      newYearShareCode: ny?.share_code ?? null,
      newYearHasPasscode: ny?.has_passcode ?? false,
    };
  });

  return { visitors, migrationMissing: false };
}

function buildFallbackSourceLabel(
  sourceType: VisitorSourceType,
  edition: SeasonalEdition | null
): string {
  if (sourceType === "invite_link") return "Personal Invite Link";
  if (edition === "christmas") return "Christmas 2026 Shared Link";
  if (edition === "new-year") return "New Year 2027 Shared Link";
  return "Shared Workspace Link";
}

/**
 * Lists non-signed-in (anonymous) visits to `ownerId`'s shared or invite links
 * that have not yet converted into an authenticated GridSpark user.
 * Never exposes token hashes, IP addresses, or private user fields.
 */
export async function listAnonymousVisitorsForOwner(ownerId: string): Promise<{
  anonymousVisitors: AnonymousVisitorSummary[];
  migrationMissing: boolean;
}> {
  const admin = createSupabaseAdminClient();
  const db = admin as unknown as {
    from: (t: string) => {
      select: (cols: string) => {
        eq: (c: string, v: string) => {
          is: (c2: string, v2: null) => {
            order: (col: string, opts: { ascending: boolean }) => {
              limit: (n: number) => Promise<{
                data: Array<{
                  id: string;
                  source_type: VisitorSourceType;
                  source_space_id: string | null;
                  edition: SeasonalEdition | null;
                  visit_count: number;
                  first_visited_at: string;
                  last_visited_at: string;
                }> | null;
                error: { code?: string; message?: string } | null;
              }>;
            };
          };
        };
      };
    };
  };

  const { data: rows, error } = await db
    .from("anonymous_link_visits")
    .select(
      "id, source_type, source_space_id, edition, visit_count, first_visited_at, last_visited_at"
    )
    .eq("owner_id", ownerId)
    .is("converted_user_id", null)
    .order("last_visited_at", { ascending: false })
    .limit(200);

  if (isMissing0015Error(error)) {
    return { anonymousVisitors: [], migrationMissing: true };
  }
  if (!rows || rows.length === 0) {
    return { anonymousVisitors: [], migrationMissing: false };
  }

  const spaceIds = Array.from(
    new Set(
      rows
        .map((r) => r.source_space_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    )
  );

  const spaceTitleMap = new Map<string, string>();
  if (spaceIds.length > 0) {
    const { data: spaces } = await (admin as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          in: (c: string, vals: string[]) => Promise<{
            data: Array<{ id: string; title: string | null }> | null;
          }>;
        };
      };
    })
      .from("user_spaces")
      .select("id, title")
      .in("id", spaceIds);

    for (const s of spaces ?? []) {
      if (s.title && s.title.trim()) {
        spaceTitleMap.set(s.id, s.title.trim());
      }
    }
  }

  const anonymousVisitors: AnonymousVisitorSummary[] = rows.map((r) => ({
    anonRecordId: r.id,
    label: "Guest Visitor",
    sourceType: r.source_type,
    sourceLabel:
      (r.source_space_id ? spaceTitleMap.get(r.source_space_id) : null) ??
      buildFallbackSourceLabel(r.source_type, r.edition),
    edition: r.edition,
    visitCount: r.visit_count,
    firstVisitedAt: r.first_visited_at,
    lastVisitedAt: r.last_visited_at,
    signedInLater: false,
  }));

  return { anonymousVisitors, migrationMissing: false };
}

/**
 * Deletes a single anonymous visitor entry strictly scoped to `ownerId`.
 */
export async function deleteAnonymousVisitorForOwner(
  ownerId: string,
  anonRecordId: string
): Promise<boolean> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await (admin as unknown as {
    from: (t: string) => {
      delete: () => {
        eq: (c: string, v: string) => {
          eq: (c2: string, v2: string) => {
            select: (cols: string) => {
              maybeSingle: () => Promise<{
                data: { id: string } | null;
                error: { message?: string } | null;
              }>;
            };
          };
        };
      };
    };
  })
    .from("anonymous_link_visits")
    .delete()
    .eq("id", anonRecordId)
    .eq("owner_id", ownerId)
    .select("id")
    .maybeSingle();

  return !error && Boolean(data);
}
