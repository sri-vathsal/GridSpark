import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { generateShareCode } from "@/lib/passcode";
import { PREMIERE_VIDEO_BUCKET } from "@/lib/premiere-video";
import { CHRISTMAS_TOGGLEABLE_FEATURES, NEW_YEAR_FEATURES } from "@/lib/editions";
import { notifySpaceOwner, toSafeOwnerSpace } from "@/lib/spaces";
import type {
  FriendParticipantProfile,
  FriendSummary,
  FriendshipWorkspaceContext,
  FeatureKey,
  SafeOwnerSpace,
  SeasonalEdition,
} from "@/types/domain";
import type {
  FriendshipRow,
  PersonalInviteCodeRow,
  SpaceFeatureRow,
  UserSpaceRow,
} from "@/types/database";

const SPACE_COLUMNS =
  "id, owner_id, edition, season_year, title, share_code, passcode_hash, accepting_responses, unboxing_unlocked, unlock_at, premiere_timezone, friendship_id, created_at, updated_at";

const FEATURE_COLUMNS =
  "id, space_id, owner_id, feature_key, edition, is_enabled, custom_prompt, config_json, created_at, updated_at";

export function isMissingMigration0009Error(error: {
  code?: string;
  message?: string;
} | null | undefined): boolean {
  if (!error) return false;
  if (
    error.code === "42P01" || // undefined_table
    error.code === "42703" || // undefined_column
    error.code === "PGRST205" // PostgREST table not found in schema cache
  ) {
    return true;
  }
  const msg = (error.message ?? "").toLowerCase();
  return (
    msg.includes("could not find the table") ||
    (msg.includes("relation") && msg.includes("does not exist")) ||
    (msg.includes("column") && msg.includes("does not exist"))
  );
}

/**
 * Returns the permanent personal invitation code for `userId`, creating one once if absent.
 */
export async function getOrCreatePersonalInvite(userId: string): Promise<{
  invite: PersonalInviteCodeRow | null;
  migrationMissing: boolean;
}> {
  const admin = createSupabaseAdminClient();
  // Cast via unknown because migration 0009 tables are not yet in generated Supabase types
  const client = admin as unknown as {
    from: (table: string) => {
      select: (cols: string) => {
        eq: (col: string, val: string) => {
          maybeSingle: () => Promise<{
            data: PersonalInviteCodeRow | null;
            error: { code?: string; message?: string } | null;
          }>;
        };
      };
      insert: (payload: { user_id: string; invite_code: string }) => {
        select: (cols: string) => {
          maybeSingle: () => Promise<{
            data: PersonalInviteCodeRow | null;
            error: { code?: string; message?: string } | null;
          }>;
        };
      };
    };
  };

  const { data: existing, error: selErr } = await client
    .from("personal_invite_codes")
    .select("user_id, invite_code, is_active, created_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (isMissingMigration0009Error(selErr)) {
    return { invite: null, migrationMissing: true };
  }
  if (existing) {
    return { invite: existing, migrationMissing: false };
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateShareCode();
    const { data: inserted, error: insErr } = await client
      .from("personal_invite_codes")
      .insert({ user_id: userId, invite_code: code })
      .select("user_id, invite_code, is_active, created_at")
      .maybeSingle();

    if (inserted) {
      return { invite: inserted, migrationMissing: false };
    }
    if (isMissingMigration0009Error(insErr)) {
      return { invite: null, migrationMissing: true };
    }
    if (insErr?.code === "23505") {
      const { data: afterRace } = await client
        .from("personal_invite_codes")
        .select("user_id, invite_code, is_active, created_at")
        .eq("user_id", userId)
        .maybeSingle();
      if (afterRace) {
        return { invite: afterRace, migrationMissing: false };
      }
      continue;
    }
    break;
  }

  return { invite: null, migrationMissing: false };
}

/**
 * Looks up public inviter metadata for a personal invitation link (safe for logged-out preview).
 */
export async function lookupPersonalInviteOwner(inviteCode: string): Promise<{
  owner: FriendParticipantProfile | null;
  migrationMissing: boolean;
}> {
  const admin = createSupabaseAdminClient();
  const client = admin as unknown as {
    from: (table: string) => {
      select: (cols: string) => {
        eq: (col: string, val: string) => {
          maybeSingle: () => Promise<{
            data: PersonalInviteCodeRow | null;
            error: { code?: string; message?: string } | null;
          }>;
        };
      };
    };
  };

  const { data: invite, error } = await client
    .from("personal_invite_codes")
    .select("user_id, invite_code, is_active, created_at")
    .eq("invite_code", inviteCode)
    .maybeSingle();

  if (isMissingMigration0009Error(error)) {
    return { owner: null, migrationMissing: true };
  }
  if (!invite || !invite.is_active) {
    return { owner: null, migrationMissing: false };
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("id, username, display_name, avatar_url")
    .eq("id", invite.user_id)
    .maybeSingle();

  if (!profile) {
    return { owner: null, migrationMissing: false };
  }

  return { owner: profile, migrationMissing: false };
}

async function ensureFriendshipSpace(
  friendshipId: string,
  ownerId: string,
  edition: SeasonalEdition,
  seasonYear: number,
  friendDisplayName: string
): Promise<UserSpaceRow | null> {
  const admin = createSupabaseAdminClient();

  const { data: existing } = await (admin as unknown as {
    from: (t: string) => {
      select: (cols: string) => {
        eq: (c: string, v: string) => {
          eq: (c2: string, v2: string) => {
            eq: (c3: string, v3: number) => {
              maybeSingle: () => Promise<{ data: UserSpaceRow | null }>;
            };
          };
        };
      };
    };
  })
    .from("user_spaces")
    .select(SPACE_COLUMNS)
    .eq("friendship_id", friendshipId)
    .eq("edition", edition)
    .eq("season_year", seasonYear)
    .maybeSingle();

  if (existing) return existing;

  const titleBase = `${friendDisplayName.slice(0, 28)}'s ${edition === "christmas" ? "Christmas" : "New Year"}`;

  let created: UserSpaceRow | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const shareCode = generateShareCode();
    const { data, error } = await (admin as unknown as {
      from: (t: string) => {
        insert: (p: Record<string, unknown>) => {
          select: (cols: string) => {
            maybeSingle: () => Promise<{
              data: UserSpaceRow | null;
              error: { code?: string; message?: string } | null;
            }>;
          };
        };
      };
    })
      .from("user_spaces")
      .insert({
        owner_id: ownerId,
        edition,
        season_year: seasonYear,
        title: titleBase.slice(0, 60),
        share_code: shareCode,
        friendship_id: friendshipId,
      })
      .select(SPACE_COLUMNS)
      .maybeSingle();

    if (data) {
      created = data;
      break;
    }
    if (error?.code === "23505") {
      // Either share_code collision or race creating the friendship space
      const { data: afterRace } = await (admin as unknown as {
        from: (t: string) => {
          select: (cols: string) => {
            eq: (c: string, v: string) => {
              eq: (c2: string, v2: string) => {
                eq: (c3: string, v3: number) => {
                  maybeSingle: () => Promise<{ data: UserSpaceRow | null }>;
                };
              };
            };
          };
        };
      })
        .from("user_spaces")
        .select(SPACE_COLUMNS)
        .eq("friendship_id", friendshipId)
        .eq("edition", edition)
        .eq("season_year", seasonYear)
        .maybeSingle();
      if (afterRace) return afterRace;
      continue;
    }
    break;
  }

  if (!created) return null;

  const defaultKeys =
    edition === "christmas"
      ? CHRISTMAS_TOGGLEABLE_FEATURES.map((f) => f.key as FeatureKey)
      : NEW_YEAR_FEATURES.map((f) => f.key as FeatureKey);

  await admin.from("space_features").insert(
    defaultKeys.map((feature_key) => ({
      space_id: created.id,
      owner_id: ownerId,
      feature_key,
      is_enabled: true,
    }))
  );

  return created;
}

/**
 * Accepts a permanent personal invitation link for `accepterId`.
 * - Prevents self-invitations.
 * - Prevents duplicate friendships (in either direction).
 * - Provisions separate isolated Christmas 2026 & New Year 2027 spaces for this friendship.
 */
export async function acceptPersonalInvite(
  accepterId: string,
  inviteCode: string
): Promise<
  | { ok: true; friendshipId: string; alreadyFriends: boolean }
  | { ok: false; status: 400 | 404 | 503; message: string }
> {
  const { owner, migrationMissing } = await lookupPersonalInviteOwner(inviteCode);
  if (migrationMissing) {
    return {
      ok: false,
      status: 503,
      message:
        "Multi-friend workspaces require migration 0009 to be applied to Supabase.",
    };
  }
  if (!owner) {
    return {
      ok: false,
      status: 404,
      message: "This invitation link is invalid or inactive.",
    };
  }
  if (owner.id === accepterId) {
    return {
      ok: false,
      status: 400,
      message: "You cannot accept your own invitation link.",
    };
  }

  const admin = createSupabaseAdminClient();
  const db = admin as unknown as {
    from: (t: string) => {
      select: (cols: string) => {
        or: (filter: string) => {
          maybeSingle: () => Promise<{
            data: FriendshipRow | null;
            error: { code?: string; message?: string } | null;
          }>;
        };
      };
      insert: (p: Record<string, unknown>) => {
        select: (cols: string) => {
          maybeSingle: () => Promise<{
            data: FriendshipRow | null;
            error: { code?: string; message?: string } | null;
          }>;
        };
      };
    };
  };

  // Check both directions to prevent duplicate friendships
  const { data: existing, error: findErr } = await db
    .from("friendships")
    .select("id, owner_id, friend_id, status, source_invite_code, created_at, updated_at")
    .or(
      `and(owner_id.eq.${owner.id},friend_id.eq.${accepterId}),and(owner_id.eq.${accepterId},friend_id.eq.${owner.id})`
    )
    .maybeSingle();

  if (isMissingMigration0009Error(findErr)) {
    return {
      ok: false,
      status: 503,
      message:
        "Multi-friend workspaces require migration 0009 to be applied to Supabase.",
    };
  }

  const { data: accepterProfile } = await admin
    .from("profiles")
    .select("id, username, display_name, avatar_url")
    .eq("id", accepterId)
    .maybeSingle();

  const labelForWorkspace = accepterProfile?.display_name ?? "Friend";

  if (existing) {
    // Ensure isolated spaces exist even if a previous run was interrupted
    await Promise.all([
      ensureFriendshipSpace(existing.id, existing.owner_id, "christmas", 2026, labelForWorkspace),
      ensureFriendshipSpace(existing.id, existing.owner_id, "new-year", 2027, labelForWorkspace),
    ]);
    return { ok: true, friendshipId: existing.id, alreadyFriends: true };
  }

  const { data: created, error: insErr } = await db
    .from("friendships")
    .insert({
      owner_id: owner.id,
      friend_id: accepterId,
      status: "accepted",
      source_invite_code: inviteCode,
    })
    .select("id, owner_id, friend_id, status, source_invite_code, created_at, updated_at")
    .maybeSingle();

  if (insErr?.code === "23505") {
    const { data: afterRace } = await db
      .from("friendships")
      .select("id, owner_id, friend_id, status, source_invite_code, created_at, updated_at")
      .or(
        `and(owner_id.eq.${owner.id},friend_id.eq.${accepterId}),and(owner_id.eq.${accepterId},friend_id.eq.${owner.id})`
      )
      .maybeSingle();
    if (afterRace) {
      return { ok: true, friendshipId: afterRace.id, alreadyFriends: true };
    }
  }

  if (!created) {
    return {
      ok: false,
      status: 503,
      message: "Unable to create friendship right now. Please try again.",
    };
  }

  await Promise.all([
    ensureFriendshipSpace(created.id, owner.id, "christmas", 2026, labelForWorkspace),
    ensureFriendshipSpace(created.id, owner.id, "new-year", 2027, labelForWorkspace),
  ]);

  await notifySpaceOwner({
    userId: owner.id,
    edition: "christmas",
    featureKey: "friendship_tree",
    title: "New friend connected!",
    body: `${labelForWorkspace} accepted your GridSpark invitation. Your private workspace is ready.`,
  });

  return { ok: true, friendshipId: created.id, alreadyFriends: false };
}

/**
 * Lists all friendships (owner or friend side) for `userId` with friend profiles,
 * available editions, and latest activity timestamp.
 */
export async function listFriendshipsForUser(userId: string): Promise<{
  friends: FriendSummary[];
  migrationMissing: boolean;
}> {
  const admin = createSupabaseAdminClient();
  const db = admin as unknown as {
    from: (t: string) => {
      select: (cols: string) => {
        or: (filter: string) => {
          order: (col: string, opts: { ascending: boolean }) => Promise<{
            data: FriendshipRow[] | null;
            error: { code?: string; message?: string } | null;
          }>;
        };
        in: (col: string, vals: string[]) => Promise<{
          data: UserSpaceRow[] | null;
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  };

  const { data: rows, error } = await db
    .from("friendships")
    .select("id, owner_id, friend_id, status, source_invite_code, created_at, updated_at")
    .or(`owner_id.eq.${userId},friend_id.eq.${userId}`)
    .order("updated_at", { ascending: false });

  if (isMissingMigration0009Error(error)) {
    return { friends: [], migrationMissing: true };
  }
  if (!rows || rows.length === 0) {
    return { friends: [], migrationMissing: false };
  }

  const otherIds = Array.from(
    new Set(rows.map((r) => (r.owner_id === userId ? r.friend_id : r.owner_id)))
  );
  const friendshipIds = rows.map((r) => r.id);

  const [profilesRes, spacesRes] = await Promise.all([
    admin
      .from("profiles")
      .select("id, username, display_name, avatar_url")
      .in("id", otherIds),
    db
      .from("user_spaces")
      .select(SPACE_COLUMNS)
      .in("friendship_id", friendshipIds),
  ]);

  const profileMap = new Map<string, FriendParticipantProfile>();
  for (const p of profilesRes.data ?? []) {
    profileMap.set(p.id, p);
  }

  const spacesByFriendship = new Map<string, UserSpaceRow[]>();
  for (const s of spacesRes.data ?? []) {
    const fId = (s as UserSpaceRow & { friendship_id?: string | null }).friendship_id;
    if (!fId) continue;
    const list = spacesByFriendship.get(fId) ?? [];
    list.push(s);
    spacesByFriendship.set(fId, list);
  }

  const friends: FriendSummary[] = rows.map((r) => {
    const isOwner = r.owner_id === userId;
    const otherId = isOwner ? r.friend_id : r.owner_id;
    const fSpaces = spacesByFriendship.get(r.id) ?? [];
    const christmasSpace = fSpaces.find((s) => s.edition === "christmas") ?? null;
    const newYearSpace = fSpaces.find((s) => s.edition === "new-year") ?? null;

    const latestTs = [
      r.updated_at,
      ...(fSpaces.map((s) => s.updated_at)),
    ].sort().pop() ?? r.updated_at;

    return {
      friendshipId: r.id,
      status: r.status,
      role: isOwner ? "owner" : "friend",
      friend: profileMap.get(otherId) ?? {
        id: otherId,
        username: "friend",
        display_name: "GridSpark Friend",
        avatar_url: null,
      },
      editions: [
        ...(christmasSpace ? (["christmas"] as const) : []),
        ...(newYearSpace ? (["new-year"] as const) : []),
      ],
      christmasSpaceId: christmasSpace?.id ?? null,
      newYearSpaceId: newYearSpace?.id ?? null,
      lastActivityAt: latestTs,
      createdAt: r.created_at,
    };
  });

  return { friends, migrationMissing: false };
}

/**
 * Authorizes strict participant access for a single friendship workspace.
 * Returns 404 if the user is not one of the two participants (zero cross-friend leakage).
 */
export async function getFriendshipWorkspaceContext(
  userId: string,
  friendshipId: string
): Promise<
  | { ok: true; context: FriendshipWorkspaceContext }
  | { ok: false; status: 404 | 503; message: string }
> {
  const admin = createSupabaseAdminClient();
  const db = admin as unknown as {
    from: (t: string) => {
      select: (cols: string) => {
        eq: (c: string, v: string) => {
          maybeSingle: () => Promise<{
            data: FriendshipRow | null;
            error: { code?: string; message?: string } | null;
          }>;
        };
      };
    };
  };

  const { data: row, error } = await db
    .from("friendships")
    .select("id, owner_id, friend_id, status, source_invite_code, created_at, updated_at")
    .eq("id", friendshipId)
    .maybeSingle();

  if (isMissingMigration0009Error(error)) {
    return {
      ok: false,
      status: 503,
      message: "Multi-friend workspaces require migration 0009.",
    };
  }

  if (!row || (row.owner_id !== userId && row.friend_id !== userId)) {
    return {
      ok: false,
      status: 404,
      message: "Friendship workspace not found.",
    };
  }

  const isOwner = row.owner_id === userId;
  const otherId = isOwner ? row.friend_id : row.owner_id;

  const [friendRes, spacesRes] = await Promise.all([
    admin
      .from("profiles")
      .select("id, username, display_name, avatar_url")
      .eq("id", otherId)
      .maybeSingle(),
    (admin as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          eq: (c: string, v: string) => Promise<{
            data: UserSpaceRow[] | null;
          }>;
        };
      };
    })
      .from("user_spaces")
      .select(SPACE_COLUMNS)
      .eq("friendship_id", row.id),
  ]);

  const fSpaces = spacesRes.data ?? [];
  const spaceIds = fSpaces.map((s) => s.id);
  const featuresBySpace = new Map<string, SpaceFeatureRow[]>();

  if (spaceIds.length > 0) {
    const { data: featRows } = await admin
      .from("space_features")
      .select(FEATURE_COLUMNS)
      .in("space_id", spaceIds);
    for (const f of featRows ?? []) {
      const list = featuresBySpace.get(f.space_id) ?? [];
      list.push(f);
      featuresBySpace.set(f.space_id, list);
    }
  }

  const mapSpace = (s: UserSpaceRow | undefined): SafeOwnerSpace | null => {
    if (!s) return null;
    const base = toSafeOwnerSpace(s, featuresBySpace.get(s.id) ?? []);
    return {
      ...base,
      role: isOwner ? "owner" : "partner",
    };
  };

  const christmasSpace = mapSpace(fSpaces.find((s) => s.edition === "christmas"));
  const newYearSpace = mapSpace(fSpaces.find((s) => s.edition === "new-year"));

  return {
    ok: true,
    context: {
      friendshipId: row.id,
      status: row.status,
      role: isOwner ? "owner" : "friend",
      friend: friendRes.data ?? {
        id: otherId,
        username: "friend",
        display_name: "GridSpark Friend",
        avatar_url: null,
      },
      christmasSpace,
      newYearSpace,
      createdAt: row.created_at,
    },
  };
}

/**
 * Deletes a friendship if and only if `userId` is one of its two participants.
 * Cascading deletes affect ONLY that friendship's isolated spaces.
 */
export async function removeFriendship(
  userId: string,
  friendshipId: string
): Promise<
  | { ok: true }
  | { ok: false; status: 404 | 503; message: string }
> {
  const admin = createSupabaseAdminClient();
  const db = admin as unknown as {
    from: (t: string) => {
      select: (cols: string) => {
        eq: (c: string, v: string) => {
          maybeSingle: () => Promise<{
            data: FriendshipRow | null;
            error: { code?: string; message?: string } | null;
          }>;
        };
      };
      delete: () => {
        eq: (c: string, v: string) => Promise<{
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  };

  const { data: existing, error: selErr } = await db
    .from("friendships")
    .select("id, owner_id, friend_id, status, source_invite_code, created_at, updated_at")
    .eq("id", friendshipId)
    .maybeSingle();

  if (isMissingMigration0009Error(selErr)) {
    return {
      ok: false,
      status: 503,
      message: "Multi-friend workspaces require migration 0009.",
    };
  }
  if (!existing || (existing.owner_id !== userId && existing.friend_id !== userId)) {
    return {
      ok: false,
      status: 404,
      message: "Friendship not found.",
    };
  }

  // Collect any uploaded Midnight Premiere video paths bound strictly to this friendship's spaces
  let storagePathsToRemove: string[] = [];
  try {
    const { data: friendshipSpaces } = await (admin as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          eq: (c: string, v: string) => Promise<{
            data: Array<{ id: string }> | null;
          }>;
        };
      };
    })
      .from("user_spaces")
      .select("id")
      .eq("friendship_id", friendshipId);

    const spaceIds = (friendshipSpaces ?? []).map((s) => s.id);
    if (spaceIds.length > 0) {
      const { data: videoRows } = await admin
        .from("midnight_premiere_videos")
        .select("storage_path")
        .in("space_id", spaceIds);
      storagePathsToRemove = (videoRows ?? []).map((v) => v.storage_path);
    }
  } catch {
    // Non-blocking lookup before cascade delete
  }

  const { error: delErr } = await db
    .from("friendships")
    .delete()
    .eq("id", friendshipId);

  if (delErr) {
    return {
      ok: false,
      status: 503,
      message: "Unable to remove friend right now.",
    };
  }

  if (storagePathsToRemove.length > 0) {
    try {
      await admin.storage
        .from(PREMIERE_VIDEO_BUCKET)
        .remove(storagePathsToRemove);
    } catch {
      // Non-blocking storage cleanup after committed DB cascade
    }
  }

  return { ok: true };
}
