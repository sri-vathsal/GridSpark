import "server-only";
import { cache } from "react";
import type {
  SpaceFeatureRow,
  UserSpaceRow,
} from "@/types/database";
import type {
  FeatureKey,
  PublicSpaceSnapshot,
  SafeOwnerSpace,
  SeasonalEdition,
} from "@/types/domain";
import type { ServerSupabaseClient } from "@/lib/supabase/server";
import { CHRISTMAS_TOGGLEABLE_FEATURES, NEW_YEAR_FEATURES } from "@/lib/editions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { generateShareCode, hashSpacePasscode } from "@/lib/passcode";
import {
  christmasFeatureKeySchema,
  newYearFeatureKeySchema,
  shareCodeSchema,
} from "@/lib/safety/moderation";

export type { PublicSpaceSnapshot, SafeOwnerSpace };

const SPACE_COLUMNS =
  "id, owner_id, edition, season_year, title, share_code, passcode_hash, accepting_responses, unboxing_unlocked, unlock_at, premiere_timezone, created_at, updated_at" as const;

const FEATURE_COLUMNS =
  "id, space_id, owner_id, feature_key, edition, is_enabled, custom_prompt, config_json, created_at, updated_at" as const;

export function isRevealUnlocked(
  space: Pick<UserSpaceRow, "unboxing_unlocked" | "unlock_at">
): boolean {
  if (space.unboxing_unlocked) {
    return true;
  }
  if (!space.unlock_at) {
    return false;
  }
  const ts = Date.parse(space.unlock_at);
  return Number.isFinite(ts) && ts <= Date.now();
}

export function toSafeOwnerSpace(
  row: UserSpaceRow,
  features: SpaceFeatureRow[]
): SafeOwnerSpace {
  return {
    id: row.id,
    owner_id: row.owner_id,
    edition: row.edition,
    season_year: row.season_year,
    title: row.title,
    share_code: row.share_code,
    has_passcode: Boolean(row.passcode_hash),
    accepting_responses: row.accepting_responses,
    unboxing_unlocked: row.unboxing_unlocked,
    unlock_at: row.unlock_at,
    premiere_timezone: row.premiere_timezone ?? "Asia/Kolkata",
    created_at: row.created_at,
    updated_at: row.updated_at,
    features,
  };
}

export function isFeatureAllowedForEdition(
  edition: SeasonalEdition,
  featureKey: FeatureKey
): boolean {
  return edition === "christmas"
    ? christmasFeatureKeySchema.safeParse(featureKey).success
    : newYearFeatureKeySchema.safeParse(featureKey).success;
}

export async function listOwnerSpaces(
  supabase: ServerSupabaseClient,
  ownerId: string
): Promise<{ data: SafeOwnerSpace[]; error: string | null }> {
  const admin = createSupabaseAdminClient();

  // Fetch owned spaces, 0007 friend-linked connections, and 0009 accepted friendships simultaneously
  const [{ data: spaces, error: spaceErr }, partnerConnsResult, friendshipsResult] =
    await Promise.all([
      supabase
        .from("user_spaces")
        .select(SPACE_COLUMNS)
        .eq("owner_id", ownerId)
        .order("created_at", { ascending: false }),
      Promise.resolve(
        admin
          .from("friendship_connections")
          .select("space_id, owner_id, partner_user_id, invite_code")
          .eq("partner_user_id", ownerId)
      ).catch(() => ({ data: null, error: { message: "optional" } })),
      Promise.resolve(
        (admin as unknown as {
          from: (t: string) => {
            select: (cols: string) => {
              eq: (c: string, v: string) => {
                or: (expr: string) => Promise<{
                  data: Array<{ id: string; owner_id: string; friend_id: string }> | null;
                  error: { message?: string } | null;
                }>;
              };
            };
          };
        })
          .from("friendships")
          .select("id, owner_id, friend_id")
          .eq("status", "accepted")
          .or(`owner_id.eq.${ownerId},friend_id.eq.${ownerId}`)
      ).catch(() => ({ data: null, error: { message: "optional" } })),
    ]);

  if (spaceErr || !spaces) {
    return { data: [], error: "Unable to load your spaces right now." };
  }

  let partnerSpaceRows: UserSpaceRow[] = [];
  const connectionBySpaceId = new Map<
    string,
    { partner_user_id: string | null; invite_code: string }
  >();
  const profileMap = new Map<
    string,
    { display_name: string; username: string }
  >();
  const featureMap = new Map<string, SpaceFeatureRow[]>();

  const ownedSpaceIds = spaces.map((s) => s.id);
  const ownedChristmasIds = spaces
    .filter((s) => s.edition === "christmas")
    .map((s) => s.id);

  const partnerConns =
    !partnerConnsResult.error && partnerConnsResult.data
      ? partnerConnsResult.data
      : [];
  const partnerSpaceIds = partnerConns.map((c) => c.space_id);
  for (const c of partnerConns) {
    connectionBySpaceId.set(c.space_id, {
      partner_user_id: c.partner_user_id,
      invite_code: c.invite_code,
    });
  }

  const acceptedFriendships =
    !friendshipsResult.error && Array.isArray(friendshipsResult.data)
      ? friendshipsResult.data
      : [];
  const acceptedFriendshipIds = acceptedFriendships.map((f) => f.id);

  // Batch owned features, owned connections, 0007 partner spaces, and 0009 friendship spaces in parallel
  const [ownedFeaturesRes, ownedConnsRes, pSpacesRes, fSpacesRes] = await Promise.all([
    ownedSpaceIds.length > 0
      ? supabase
          .from("space_features")
          .select(FEATURE_COLUMNS)
          .eq("owner_id", ownerId)
          .in("space_id", ownedSpaceIds)
      : Promise.resolve({ data: [] as SpaceFeatureRow[], error: null }),
    ownedChristmasIds.length > 0
      ? Promise.resolve(
          admin
            .from("friendship_connections")
            .select("space_id, owner_id, partner_user_id, invite_code")
            .in("space_id", ownedChristmasIds)
        ).catch(() => ({ data: null }))
      : Promise.resolve({ data: null }),
    partnerSpaceIds.length > 0
      ? Promise.resolve(
          admin
            .from("user_spaces")
            .select(SPACE_COLUMNS)
            .in("id", partnerSpaceIds)
            .eq("edition", "christmas")
            .order("created_at", { ascending: false })
        ).catch(() => ({ data: null }))
      : Promise.resolve({ data: null }),
    acceptedFriendshipIds.length > 0
      ? Promise.resolve(
          (admin as unknown as {
            from: (t: string) => {
              select: (cols: string) => {
                in: (c: string, vals: string[]) => {
                  eq: (c2: string, v2: string) => {
                    neq: (c3: string, v3: string) => {
                      order: (col: string, opts: { ascending: boolean }) => Promise<{
                        data: UserSpaceRow[] | null;
                      }>;
                    };
                  };
                };
              };
            };
          })
            .from("user_spaces")
            .select(SPACE_COLUMNS)
            .in("friendship_id", acceptedFriendshipIds)
            .eq("edition", "christmas")
            .neq("owner_id", ownerId)
            .order("created_at", { ascending: false })
        ).catch(() => ({ data: null }))
      : Promise.resolve({ data: null }),
  ]);

  if (ownedFeaturesRes.error) {
    return { data: [], error: "Unable to load space features right now." };
  }
  for (const feat of ownedFeaturesRes.data ?? []) {
    const existing = featureMap.get(feat.space_id) ?? [];
    existing.push(feat);
    featureMap.set(feat.space_id, existing);
  }
  for (const c of ownedConnsRes.data ?? []) {
    connectionBySpaceId.set(c.space_id, {
      partner_user_id: c.partner_user_id,
      invite_code: c.invite_code,
    });
  }
  const mergedPartnerSpaces = new Map<string, UserSpaceRow>();
  for (const row of pSpacesRes.data ?? []) {
    mergedPartnerSpaces.set(row.id, row);
  }
  for (const row of fSpacesRes?.data ?? []) {
    mergedPartnerSpaces.set(row.id, row);
  }
  partnerSpaceRows = Array.from(mergedPartnerSpaces.values());

  const profileIdsToLoad = new Set<string>();
  for (const s of partnerSpaceRows) {
    profileIdsToLoad.add(s.owner_id);
  }
  for (const conn of connectionBySpaceId.values()) {
    if (conn.partner_user_id) profileIdsToLoad.add(conn.partner_user_id);
  }

  const partnerIds = partnerSpaceRows.map((s) => s.id);
  const [profilesRes, partnerFeaturesRes] = await Promise.all([
    profileIdsToLoad.size > 0
      ? Promise.resolve(
          admin
            .from("profiles")
            .select("id, display_name, username")
            .in("id", Array.from(profileIdsToLoad))
        ).catch(() => ({ data: null }))
      : Promise.resolve({ data: null }),
    partnerIds.length > 0
      ? Promise.resolve(
          admin
            .from("space_features")
            .select(FEATURE_COLUMNS)
            .in("space_id", partnerIds)
        ).catch(() => ({ data: null }))
      : Promise.resolve({ data: null }),
  ]);

  for (const p of profilesRes.data ?? []) {
    profileMap.set(p.id, {
      display_name: p.display_name,
      username: p.username,
    });
  }
  for (const feat of partnerFeaturesRes.data ?? []) {
    const existing = featureMap.get(feat.space_id) ?? [];
    existing.push(feat);
    featureMap.set(feat.space_id, existing);
  }

  const allSpaces: Array<{ row: UserSpaceRow; role: "owner" | "partner" }> = [
    ...spaces.map((row) => ({ row, role: "owner" as const })),
    ...partnerSpaceRows
      .filter((pRow) => !spaces.some((s) => s.id === pRow.id))
      .map((row) => ({ row, role: "partner" as const })),
  ];

  if (allSpaces.length === 0) {
    return { data: [], error: null };
  }

  return {
    data: allSpaces.map(({ row, role }) => {
      const base = toSafeOwnerSpace(row, featureMap.get(row.id) ?? []);
      const conn = connectionBySpaceId.get(row.id);
      const partnerProf = conn?.partner_user_id
        ? profileMap.get(conn.partner_user_id)
        : undefined;
      const ownerProf = profileMap.get(row.owner_id);
      return {
        ...base,
        role,
        invite_code: role === "owner" ? (conn?.invite_code ?? null) : null,
        partner_display_name: partnerProf?.display_name ?? null,
        partner_username: partnerProf?.username ?? null,
        owner_display_name: ownerProf?.display_name ?? null,
        owner_username: ownerProf?.username ?? null,
      };
    }),
    error: null,
  };
}

export async function getOwnerSpace(
  supabase: ServerSupabaseClient,
  ownerId: string,
  spaceId: string
): Promise<UserSpaceRow | null> {
  const { data } = await supabase
    .from("user_spaces")
    .select(SPACE_COLUMNS)
    .eq("id", spaceId)
    .eq("owner_id", ownerId)
    .maybeSingle();

  return data ?? null;
}

export async function createOwnerSpace(
  _supabase: ServerSupabaseClient,
  ownerId: string,
  input: {
    edition: SeasonalEdition;
    season_year?: number;
    title?: string | null;
    passcode?: string | null;
  }
): Promise<
  | { ok: true; space: SafeOwnerSpace }
  | { ok: false; status: number; message: string }
> {
  const seasonYear = input.season_year ?? 2027;
  const passcodeHash = input.passcode ? hashSpacePasscode(input.passcode) : null;
  const admin = createSupabaseAdminClient();

  // Check for an existing personal space for (owner_id, edition, season_year) first.
  // Using admin strictly server-side (after getAuthenticatedSession verified ownerId)
  // avoids the PostgreSQL INSERT ... RETURNING RLS snapshot issue where
  // user_spaces_select_own calls STABLE is_space_participant(id, auth.uid()).
  const { data: existingPersonal } = await (admin as unknown as {
    from: (t: string) => {
      select: (cols: string) => {
        eq: (c: string, v: string) => {
          eq: (c2: string, v2: string) => {
            eq: (c3: string, v3: number) => {
              is: (c4: string, v4: null) => {
                maybeSingle: () => Promise<{ data: { id: string } | null }>;
              };
            };
          };
        };
      };
    };
  })
    .from("user_spaces")
    .select("id")
    .eq("owner_id", ownerId)
    .eq("edition", input.edition)
    .eq("season_year", seasonYear)
    .is("friendship_id", null)
    .maybeSingle();

  if (existingPersonal) {
    return {
      ok: false,
      status: 409,
      message: `You already created a ${input.edition} space for ${seasonYear}.`,
    };
  }

  let createdSpace: UserSpaceRow | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const shareCode = generateShareCode();
    const { data, error } = await admin
      .from("user_spaces")
      .insert({
        owner_id: ownerId,
        edition: input.edition,
        season_year: seasonYear,
        title: input.title ?? null,
        share_code: shareCode,
        passcode_hash: passcodeHash,
      })
      .select(SPACE_COLUMNS)
      .maybeSingle();

    if (data) {
      createdSpace = data;
      break;
    }

    if (error?.code === "23505") {
      const msg = error.message ?? "";
      if (
        msg.includes("user_spaces_owner_edition_year_unique") ||
        msg.includes("user_spaces_personal_unique_idx") ||
        msg.includes("user_spaces_friendship_unique_idx")
      ) {
        return {
          ok: false,
          status: 409,
          message: `You already created a ${input.edition} space for ${seasonYear}.`,
        };
      }
      continue;
    }

    if (process.env.NODE_ENV !== "production") {
      console.error("[createOwnerSpace] insert failed", {
        code: error?.code,
        message: error?.message,
        edition: input.edition,
        seasonYear,
      });
    }

    return {
      ok: false,
      status: 400,
      message:
        error?.message && process.env.NODE_ENV !== "production"
          ? `Unable to create space: ${error.message}`
          : "Unable to create space. Please verify your settings.",
    };
  }

  if (!createdSpace) {
    return {
      ok: false,
      status: 500,
      message: "Could not allocate a unique share link. Please try again.",
    };
  }

  const defaultKeys =
    input.edition === "christmas"
      ? CHRISTMAS_TOGGLEABLE_FEATURES.map((f) => f.key as FeatureKey)
      : NEW_YEAR_FEATURES.map((f) => f.key as FeatureKey);

  const { data: insertedFeatures, error: featError } = await admin
    .from("space_features")
    .insert(
      defaultKeys.map((feature_key) => ({
        space_id: createdSpace.id,
        owner_id: ownerId,
        feature_key,
        is_enabled: true,
      }))
    )
    .select(FEATURE_COLUMNS);

  if (featError) {
    if (process.env.NODE_ENV !== "production") {
      console.error("[createOwnerSpace] default features insert failed", {
        code: featError.code,
        message: featError.message,
      });
    }
    // Roll back so failed requests never leave partial records
    await admin.from("user_spaces").delete().eq("id", createdSpace.id);
    return {
      ok: false,
      status: 500,
      message: "Unable to initialize workspace features. Please try again.",
    };
  }

  let inviteCode: string | null = null;
  if (input.edition === "christmas") {
    try {
      const generatedInvite = generateShareCode();
      const { data: conn } = await admin
        .from("friendship_connections")
        .insert({
          space_id: createdSpace.id,
          owner_id: ownerId,
          edition: "christmas",
          invite_code: generatedInvite,
        })
        .select("invite_code")
        .maybeSingle();
      inviteCode = conn?.invite_code ?? null;

      await admin.from("unboxing_links").insert({
        space_id: createdSpace.id,
        owner_id: ownerId,
        edition: "christmas",
        recipient_label: "Christmas Surprise Link",
        link_token: createdSpace.share_code,
        is_default: true,
      });
    } catch {
      // Non-blocking if migration 0007 has not been applied yet
    }
  }

  return {
    ok: true,
    space: {
      ...toSafeOwnerSpace(createdSpace, insertedFeatures ?? []),
      role: "owner",
      invite_code: inviteCode,
    },
  };
}

/**
 * Loads sanitized public metadata for `/p/[shareCode]` via service_role.
 * Deduplicated per RSC request via React cache(); `passcode_hash` is checked
 * strictly server-side and converted to boolean `has_passcode` (never returned).
 */
export const getPublicSpaceSnapshot = cache(async function getPublicSpaceSnapshot(
  rawShareCode: string
): Promise<PublicSpaceSnapshot | null> {
  const parsedCode = shareCodeSchema.safeParse(rawShareCode);
  if (!parsedCode.success) {
    return null;
  }

  const admin = createSupabaseAdminClient();
  const { data: space, error: spaceErr } = await admin
    .from("user_spaces")
    .select(
      "id, owner_id, edition, season_year, title, share_code, passcode_hash, accepting_responses, unboxing_unlocked, unlock_at, premiere_timezone"
    )
    .eq("share_code", parsedCode.data)
    .maybeSingle();

  if (spaceErr || !space) {
    return null;
  }

  const hasPasscode = Boolean(space.passcode_hash);

  const [{ data: owner }, { data: features }] = await Promise.all([
    admin
      .from("profiles")
      .select("display_name, username, student_tag")
      .eq("id", space.owner_id)
      .maybeSingle(),
    admin
      .from("space_features")
      .select("feature_key, is_enabled, custom_prompt")
      .eq("space_id", space.id)
      .eq("owner_id", space.owner_id),
  ]);

  let bestieQuiz: PublicSpaceSnapshot["bestieQuiz"] = null;
  let bestieAttempts: PublicSpaceSnapshot["bestieAttempts"] = undefined;
  let bingoBoard: PublicSpaceSnapshot["bingoBoard"] = null;
  let bingoStamps: PublicSpaceSnapshot["bingoStamps"] = undefined;
  let publicResolutions: PublicSpaceSnapshot["publicResolutions"] = undefined;
  let midnightPremiere: PublicSpaceSnapshot["midnightPremiere"] = null;

  if (space.edition === "new-year") {
    const [{ data: quiz }, { data: board }, { count: videoCount }, resListRes] =
      await Promise.all([
        admin
          .from("bestie_quizzes")
          .select("id, title, updated_at")
          .eq("space_id", space.id)
          .eq("owner_id", space.owner_id)
          .maybeSingle(),
        admin
          .from("prediction_bingo_boards")
          .select("id, grid_size, tiles, updated_at")
          .eq("space_id", space.id)
          .eq("owner_id", space.owner_id)
          .maybeSingle(),
        admin
          .from("midnight_premiere_videos")
          .select("id", { head: true, count: "exact" })
          .eq("space_id", space.id)
          .eq("owner_id", space.owner_id),
        !hasPasscode
          ? admin
              .from("resolutions")
              .select("id, title, category, is_completed, sort_order, created_at")
              .eq("space_id", space.id)
              .eq("owner_id", space.owner_id)
              .eq("is_private", false)
              .order("sort_order", { ascending: true })
              .order("created_at", { ascending: true })
              .limit(100)
          : Promise.resolve({ data: null }),
      ]);

    if (quiz) {
      bestieQuiz = {
        id: quiz.id,
        title: quiz.title,
        updated_at: quiz.updated_at,
        // Sanitized questions are loaded via POST /api/guest/[shareCode]/quiz
        // so raw `correctIndex` JSONB never touches Next.js RSC streams.
        questions: [],
      };
    }

    if (board) {
      bingoBoard = {
        id: board.id,
        grid_size: board.grid_size,
        tiles: board.tiles,
        updated_at: board.updated_at,
      };
    }

    if (!hasPasscode) {
      const [attemptsRes, stampsRes] = await Promise.all([
        quiz
          ? admin
              .from("bestie_attempts")
              .select("id, guest_name, score, total_questions, created_at")
              .eq("quiz_id", quiz.id)
              .eq("owner_id", space.owner_id)
              .eq("is_hidden", false)
              .order("created_at", { ascending: false })
              .limit(100)
          : Promise.resolve({ data: [] }),
        board
          ? admin
              .from("prediction_bingo_stamps")
              .select("id, guest_alias, selected_indices, custom_prediction, created_at")
              .eq("board_id", board.id)
              .eq("owner_id", space.owner_id)
              .eq("is_hidden", false)
              .order("created_at", { ascending: false })
              .limit(100)
          : Promise.resolve({ data: [] }),
      ]);
      bestieAttempts = attemptsRes.data ?? [];
      bingoStamps = stampsRes.data ?? [];
      publicResolutions = resListRes.data ?? [];
    }

    midnightPremiere = {
      hasVideo: (videoCount ?? 0) > 0,
      unlockAt: space.unlock_at,
      premiereTimezone: space.premiere_timezone ?? "Asia/Kolkata",
      isUnlocked: isRevealUnlocked(space),
      serverNow: new Date().toISOString(),
    };
  }

  return {
    space: {
      id: space.id,
      owner_id: space.owner_id,
      edition: space.edition,
      season_year: space.season_year,
      title: space.title,
      share_code: space.share_code,
      has_passcode: hasPasscode,
      accepting_responses: space.accepting_responses,
      unboxing_unlocked: space.unboxing_unlocked,
      unlock_at: space.unlock_at,
      premiere_timezone: space.premiere_timezone ?? "Asia/Kolkata",
      is_reveal_unlocked: isRevealUnlocked(space),
    },
    owner: {
      display_name: owner?.display_name ?? "GridSpark Friend",
      username: owner?.username ?? "friend",
      student_tag: owner?.student_tag ?? null,
    },
    features: (features ?? []).map((f) => ({
      feature_key: f.feature_key,
      is_enabled: f.is_enabled,
      custom_prompt: f.custom_prompt,
    })),
    bestieQuiz,
    bestieAttempts,
    bingoBoard,
    bingoStamps,
    publicResolutions,
    midnightPremiere,
  };
});

/**
 * Trusted server-only notification writer used strictly after validated guest submissions.
 */
export async function notifySpaceOwner(input: {
  userId: string;
  edition: SeasonalEdition;
  featureKey: FeatureKey;
  title: string;
  body: string;
}): Promise<void> {
  if (!isFeatureAllowedForEdition(input.edition, input.featureKey)) {
    return;
  }

  try {
    const admin = createSupabaseAdminClient();
    await admin.from("notifications").insert({
      user_id: input.userId,
      edition: input.edition,
      feature_key: input.featureKey,
      title: input.title.trim().slice(0, 100),
      body: input.body.trim().slice(0, 180),
    });
  } catch {
    // Notification insert is secondary to the committed guest submission.
  }
}
