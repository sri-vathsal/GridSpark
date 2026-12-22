import "server-only";
import type {
  FriendshipAwardRow,
  FriendshipConnectionRow,
  FriendshipTreeItemRow,
  UnboxingLinkRow,
  UnboxingReplyRow,
  UserSpaceRow,
  VirtualTreeConfigRow,
  VirtualTreeDecorationRow,
} from "@/types/database";
import type { UnboxingLinkWithReplies } from "@/types/domain";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isAutomatedPreviewOrBot } from "@/lib/crawler";
import { generateShareCode } from "@/lib/passcode";
import { notifySpaceOwner } from "@/lib/spaces";
import {
  getRecipientGiftStatesMap,
  getRecipientUnsaidStatesMap,
  recordRecipientGiftOpen,
} from "@/lib/recipient-state";

export interface ParticipantProfileBrief {
  id: string;
  display_name: string;
  username: string;
}

export interface ChristmasParticipantContext {
  space: Pick<
    UserSpaceRow,
    | "id"
    | "owner_id"
    | "edition"
    | "season_year"
    | "title"
    | "share_code"
    | "accepting_responses"
    | "unboxing_unlocked"
    | "unlock_at"
  >;
  role: "owner" | "partner";
  connection: FriendshipConnectionRow | null;
  ownerProfile: ParticipantProfileBrief;
  partnerProfile: ParticipantProfileBrief | null;
}

export function isMissingMigration0007Error(error: {
  code?: string;
  message?: string;
} | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    Boolean(error.message?.includes("does not exist")) ||
    Boolean(error.message?.includes("Could not find the table"))
  );
}

export async function ensureSpaceConnection(
  spaceId: string,
  ownerId: string
): Promise<FriendshipConnectionRow | null> {
  const admin = createSupabaseAdminClient();
  const { data: existing, error: selErr } = await admin
    .from("friendship_connections")
    .select("*")
    .eq("space_id", spaceId)
    .maybeSingle();

  if (isMissingMigration0007Error(selErr)) {
    return null;
  }
  if (existing) {
    return existing;
  }

  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: inserted, error: insErr } = await admin
      .from("friendship_connections")
      .insert({
        space_id: spaceId,
        owner_id: ownerId,
        edition: "christmas",
        invite_code: generateShareCode(),
      })
      .select("*")
      .maybeSingle();

    if (inserted) {
      return inserted;
    }
    if (insErr?.code === "23505") {
      const { data: afterRace } = await admin
        .from("friendship_connections")
        .select("*")
        .eq("space_id", spaceId)
        .maybeSingle();
      if (afterRace) return afterRace;
      continue;
    }
    break;
  }
  return null;
}

export async function getChristmasParticipantContext(
  userId: string,
  spaceId: string
): Promise<
  | { ok: true; ctx: ChristmasParticipantContext }
  | { ok: false; status: 403 | 404; message: string }
> {
  const admin = createSupabaseAdminClient();
  const [{ data: space, error: spaceErr }, existingConnRes] = await Promise.all([
    admin
      .from("user_spaces")
      .select(
        "id, owner_id, edition, season_year, title, share_code, accepting_responses, unboxing_unlocked, unlock_at, friendship_id"
      )
      .eq("id", spaceId)
      .maybeSingle(),
    admin
      .from("friendship_connections")
      .select("*")
      .eq("space_id", spaceId)
      .maybeSingle(),
  ]);

  if (spaceErr || !space || space.edition !== "christmas") {
    return { ok: false, status: 404, message: "Christmas space not found." };
  }

  const connection =
    existingConnRes.data ?? (await ensureSpaceConnection(space.id, space.owner_id));

  const isOwner = space.owner_id === userId;
  let isPartner = Boolean(
    connection && connection.partner_user_id === userId
  );
  let friendshipPartnerId: string | null = connection?.partner_user_id ?? null;

  // Also authorize accepted pairwise friendship participants (migration 0009)
  const spaceFriendshipId = (space as { friendship_id?: string | null }).friendship_id;
  if (!isOwner && !isPartner && spaceFriendshipId) {
    const { data: friendship } = await (admin as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          eq: (c: string, v: string) => {
            maybeSingle: () => Promise<{
              data: {
                owner_id: string;
                friend_id: string;
                status: string;
              } | null;
            }>;
          };
        };
      };
    })
      .from("friendships")
      .select("owner_id, friend_id, status")
      .eq("id", spaceFriendshipId)
      .maybeSingle();

    if (
      friendship &&
      friendship.status === "accepted" &&
      (friendship.owner_id === userId || friendship.friend_id === userId)
    ) {
      isPartner = true;
      friendshipPartnerId =
        friendship.owner_id === space.owner_id
          ? friendship.friend_id
          : friendship.owner_id;
    }
  }

  if (!isOwner && !isPartner) {
    return {
      ok: false,
      status: 404,
      message: "Christmas space not found.",
    };
  }

  const profileIds = [space.owner_id];
  if (friendshipPartnerId) {
    profileIds.push(friendshipPartnerId);
  }

  const { data: profiles } = await admin
    .from("profiles")
    .select("id, display_name, username")
    .in("id", profileIds);

  const ownerRow = profiles?.find((p) => p.id === space.owner_id);
  const partnerRow = friendshipPartnerId
    ? profiles?.find((p) => p.id === friendshipPartnerId) ?? null
    : null;

  return {
    ok: true,
    ctx: {
      space,
      role: isOwner ? "owner" : "partner",
      connection,
      ownerProfile: ownerRow ?? {
        id: space.owner_id,
        display_name: "Space Host",
        username: "host",
      },
      partnerProfile: partnerRow,
    },
  };
}

export async function claimSpaceFriendshipInvite(
  userId: string,
  inviteCode: string
): Promise<
  | { ok: true; spaceId: string; alreadyJoined: boolean }
  | { ok: false; status: 400 | 404 | 409 | 503; message: string }
> {
  const admin = createSupabaseAdminClient();
  const { data: conn, error: findErr } = await admin
    .from("friendship_connections")
    .select("*")
    .eq("invite_code", inviteCode)
    .maybeSingle();

  if (isMissingMigration0007Error(findErr)) {
    return {
      ok: false,
      status: 503,
      message:
        "Shared Friendship Tree & Awards database tables require migration 0007.",
    };
  }

  if (findErr || !conn) {
    return {
      ok: false,
      status: 404,
      message: "Friendship invite code was not found.",
    };
  }

  if (conn.owner_id === userId) {
    return {
      ok: false,
      status: 400,
      message: "You are already the host of this Christmas space.",
    };
  }

  if (conn.partner_user_id === userId) {
    return { ok: true, spaceId: conn.space_id, alreadyJoined: true };
  }

  if (conn.partner_user_id !== null) {
    return {
      ok: false,
      status: 409,
      message:
        "This shared Christmas 2026 space already has two participants.",
    };
  }

  const { data: claimed, error: claimErr } = await admin
    .from("friendship_connections")
    .update({
      partner_user_id: userId,
      joined_at: new Date().toISOString(),
    })
    .eq("id", conn.id)
    .is("partner_user_id", null)
    .select("space_id")
    .maybeSingle();

  if (claimErr || !claimed) {
    return {
      ok: false,
      status: 409,
      message:
        "This invite was just claimed by another participant.",
    };
  }

  const { data: partnerProfile } = await admin
    .from("profiles")
    .select("display_name")
    .eq("id", userId)
    .maybeSingle();

  await notifySpaceOwner({
    userId: conn.owner_id,
    edition: "christmas",
    featureKey: "friendship_tree",
    title: "Your friend joined your Christmas space!",
    body: `${partnerProfile?.display_name ?? "Your friend"} joined your shared Our Virtual Christmas Tree & Friendship Awards space.`,
  });

  return { ok: true, spaceId: claimed.space_id, alreadyJoined: false };
}

export async function listSharedTreeItems(
  spaceId: string
): Promise<{ items: FriendshipTreeItemRow[]; migrationMissing: boolean }> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("friendship_tree_items")
    .select("*")
    .eq("space_id", spaceId)
    .order("created_at", { ascending: false });

  if (isMissingMigration0007Error(error)) {
    return { items: [], migrationMissing: true };
  }
  return { items: data ?? [], migrationMissing: false };
}

export async function listVirtualTreeState(spaceId: string): Promise<{
  config: VirtualTreeConfigRow | null;
  decorations: VirtualTreeDecorationRow[];
  migrationMissing: boolean;
}> {
  const admin = createSupabaseAdminClient();
  const [cfgRes, decRes] = await Promise.all([
    admin
      .from("virtual_tree_configs")
      .select("*")
      .eq("space_id", spaceId)
      .maybeSingle(),
    admin
      .from("virtual_tree_decorations")
      .select("*")
      .eq("space_id", spaceId)
      .order("created_at", { ascending: true })
      .limit(200),
  ]);

  if (
    isMissingMigration0007Error(cfgRes.error) ||
    isMissingMigration0007Error(decRes.error)
  ) {
    return { config: null, decorations: [], migrationMissing: true };
  }

  let config = cfgRes.data ?? null;
  if (!config && !cfgRes.error) {
    const { data: inserted } = await admin
      .from("virtual_tree_configs")
      .insert({ space_id: spaceId })
      .select("*")
      .maybeSingle();
    if (inserted) {
      config = inserted;
    } else {
      const { data: refetch } = await admin
        .from("virtual_tree_configs")
        .select("*")
        .eq("space_id", spaceId)
        .maybeSingle();
      config = refetch ?? null;
    }
  }

  return {
    config,
    decorations: decRes.data ?? [],
    migrationMissing: false,
  };
}

export async function listFriendshipAwards(
  spaceId: string
): Promise<{ awards: FriendshipAwardRow[]; migrationMissing: boolean }> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("friendship_awards")
    .select("*")
    .eq("space_id", spaceId)
    .order("created_at", { ascending: false })
    .limit(200);

  if (isMissingMigration0007Error(error)) {
    return { awards: [], migrationMissing: true };
  }
  return { awards: data ?? [], migrationMissing: false };
}

export async function ensureDefaultUnboxingLink(
  spaceId: string,
  ownerId: string,
  shareCode: string
): Promise<UnboxingLinkRow | null> {
  const admin = createSupabaseAdminClient();
  const { data: existing, error: selErr } = await admin
    .from("unboxing_links")
    .select("*")
    .eq("space_id", spaceId)
    .eq("is_default", true)
    .maybeSingle();

  if (isMissingMigration0007Error(selErr)) {
    return null;
  }
  if (existing) {
    return existing;
  }

  const { data: inserted } = await admin
    .from("unboxing_links")
    .insert({
      space_id: spaceId,
      owner_id: ownerId,
      edition: "christmas",
      recipient_label: "Christmas Surprise Link",
      link_token: shareCode,
      is_default: true,
    })
    .select("*")
    .maybeSingle();

  if (inserted) return inserted;

  const { data: afterRace } = await admin
    .from("unboxing_links")
    .select("*")
    .eq("space_id", spaceId)
    .eq("is_default", true)
    .maybeSingle();

  return afterRace ?? null;
}

export async function listOwnerUnboxingLinksWithReplies(
  spaceId: string,
  ownerId: string,
  shareCode: string
): Promise<{ links: UnboxingLinkWithReplies[]; migrationMissing: boolean }> {
  const admin = createSupabaseAdminClient();

  const [linksRes, repliesRes] = await Promise.all([
    admin
      .from("unboxing_links")
      .select("*")
      .eq("space_id", spaceId)
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("unboxing_replies")
      .select("*")
      .eq("space_id", spaceId)
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  if (isMissingMigration0007Error(linksRes.error)) {
    return { links: [], migrationMissing: true };
  }

  let linkRows = linksRes.data ?? [];
  if (!linkRows.some((l) => l.is_default)) {
    const defaultLink = await ensureDefaultUnboxingLink(spaceId, ownerId, shareCode);
    if (defaultLink && !linkRows.some((l) => l.id === defaultLink.id)) {
      linkRows = [defaultLink, ...linkRows];
    }
  }
  if (linkRows.length === 0) {
    return { links: [], migrationMissing: false };
  }

  const replies = repliesRes.data;

  const replyMap = new Map<string, UnboxingReplyRow[]>();
  for (const r of replies ?? []) {
    const arr = replyMap.get(r.unboxing_link_id) ?? [];
    arr.push(r);
    replyMap.set(r.unboxing_link_id, arr);
  }

  return {
    links: linkRows.map((link) => ({
      ...link,
      replies: replyMap.get(link.id) ?? [],
    })),
    migrationMissing: false,
  };
}

export async function resolveUnboxingLinkForGuest(
  spaceId: string,
  ownerId: string,
  shareCode: string,
  linkToken?: string
): Promise<UnboxingLinkRow | null> {
  const admin = createSupabaseAdminClient();
  if (linkToken) {
    const { data, error } = await admin
      .from("unboxing_links")
      .select("*")
      .eq("space_id", spaceId)
      .eq("link_token", linkToken)
      .maybeSingle();

    if (isMissingMigration0007Error(error)) {
      return null;
    }
    return data ?? null;
  }

  return ensureDefaultUnboxingLink(spaceId, ownerId, shareCode);
}

export async function recordGenuineUnboxingOpen(input: {
  spaceId: string;
  ownerId: string;
  shareCode: string;
  linkToken?: string;
  headers: Headers;
  viewerUserId?: string | null;
}): Promise<{ recorded: boolean; reason?: string }> {
  if (isAutomatedPreviewOrBot(input.headers)) {
    return { recorded: false, reason: "bot_or_preview" };
  }

  if (input.viewerUserId && input.viewerUserId === input.ownerId) {
    return { recorded: false, reason: "owner_preview" };
  }

  const link = await resolveUnboxingLinkForGuest(
    input.spaceId,
    input.ownerId,
    input.shareCode,
    input.linkToken
  );

  if (!link) {
    return { recorded: false, reason: "link_not_found" };
  }

  // Record per-recipient state ONLY when we have an authenticated non-owner recipient.
  // NEVER mutate global unboxing_links.status / first_opened_at across recipients.
  if (!input.viewerUserId) {
    return { recorded: false, reason: "unauthenticated_ephemeral" };
  }

  const tracked = await recordRecipientGiftOpen({
    spaceId: input.spaceId,
    giftId: link.id,
    recipientUserId: input.viewerUserId,
  });

  if (!tracked.ok) {
    return { recorded: false, reason: tracked.migrationMissing ? "migration_0013_pending" : "update_failed" };
  }

  if (tracked.isFirstOpen) {
    await notifySpaceOwner({
      userId: input.ownerId,
      edition: "christmas",
      featureKey: "christmas_unboxing",
      title: "Christmas Unboxing link opened!",
      body: `Your "${link.recipient_label}" link was opened by a recipient for the first time.`,
    });
  }

  return { recorded: true };
}

export interface PublicChristmasUnsaidNote {
  id: string;
  tag: string | null;
  created_at: string;
  is_opened: boolean;
  message: string | null;
}

export interface PublicChristmasGiftReply {
  id: string;
  sender_alias: string;
  reply_message: string;
  created_at: string;
}

export interface PublicChristmasGift {
  id: string;
  recipient_label: string;
  gift_message: string | null;
  unlock_at: string | null;
  status: "not_opened" | "opened" | "replied";
  is_unlocked: boolean;
  first_opened_at: string | null;
  replied_at: string | null;
  created_at: string;
  replies: PublicChristmasGiftReply[];
}

export interface PublicChristmasExperience {
  unsaidNotes: PublicChristmasUnsaidNote[];
  virtualTreeConfig: VirtualTreeConfigRow | null;
  virtualTreeDecorations: VirtualTreeDecorationRow[];
  awards: FriendshipAwardRow[];
  gifts: PublicChristmasGift[];
  serverNow: string;
}

/**
 * Loads the owner's prepared Christmas experience for the public shared link (/p/[shareCode]).
 * Strictly read-only, scoped to `spaceId`, never exposes private account IDs, emails,
 * sender/recipient names on Unsaid Chapter notes, or locked gift messages.
 */
export async function getPublicChristmasExperience(
  spaceId: string,
  ownerId?: string,
  viewerUserId: string | null = null
): Promise<PublicChristmasExperience> {
  const admin = createSupabaseAdminClient();
  const [
    entriesRes,
    virtualTreeRes,
    awardsRes,
    giftsRes,
    unsaidStateMap,
    giftStateMap,
  ] = await Promise.all([
    admin
      .from("christmas_entries")
      .select("id, message, payload, created_at")
      .eq("space_id", spaceId)
      .eq("feature_key", "unsaid_chapter")
      .eq("is_hidden", false)
      .order("created_at", { ascending: false })
      .limit(100),
    listVirtualTreeState(spaceId),
    listFriendshipAwards(spaceId),
    (admin as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          eq: (c: string, v: string) => {
            order: (col: string, opts: { ascending: boolean }) => Promise<{
              data: Array<{
                id: string;
                recipient_label: string;
                gift_message: string | null;
                unlock_at: string | null;
                status: "not_opened" | "opened" | "replied";
                first_opened_at: string | null;
                replied_at: string | null;
                created_at: string;
              }> | null;
              error: { code?: string; message?: string } | null;
            }>;
          };
        };
      };
    })
      .from("unboxing_links")
      .select(
        "id, recipient_label, gift_message, unlock_at, status, first_opened_at, replied_at, created_at"
      )
      .eq("space_id", spaceId)
      .order("created_at", { ascending: false }),
    getRecipientUnsaidStatesMap(spaceId, viewerUserId),
    getRecipientGiftStatesMap(spaceId, viewerUserId),
  ]);

  // Every recipient gets their OWN independent opened/unopened state.
  // Never fall back to global christmas_entries.is_opened for recipients!
  const unsaidNotes: PublicChristmasUnsaidNote[] = (entriesRes.data ?? []).map(
    (entry) => {
      const payload = entry.payload as Record<string, unknown> | null;
      const tag =
        typeof payload?.tag === "string" && payload.tag.trim().length > 0
          ? payload.tag.trim()
          : null;
      const isOpenedForViewer = Boolean(unsaidStateMap.get(entry.id)?.is_opened);
      return {
        id: entry.id,
        tag,
        created_at: entry.created_at,
        is_opened: isOpenedForViewer,
        // Mask message until THIS recipient opens it so new recipients always start sealed
        message: isOpenedForViewer ? entry.message : null,
      };
    }
  );

  // Fallback gracefully if migration 0012 columns are absent on another environment
  let rawGifts = giftsRes.data ?? [];
  if (giftsRes.error) {
    const fallbackRes = await admin
      .from("unboxing_links")
      .select("id, recipient_label, status, first_opened_at, replied_at, created_at")
      .eq("space_id", spaceId)
      .order("created_at", { ascending: false });
    rawGifts = (fallbackRes.data ?? []).map((g) => ({
      ...g,
      gift_message: null,
      unlock_at: null,
    }));
  }

  const giftIds = rawGifts.map((g) => g.id);
  const repliesByGift = new Map<string, PublicChristmasGiftReply[]>();
  if (giftIds.length > 0 && viewerUserId) {
    const replyRes = await (admin as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          in: (c: string, vals: string[]) => {
            eq: (c2: string, v2: string) => {
              order: (col: string, opts: { ascending: boolean }) => Promise<{
                data: Array<{
                  id: string;
                  unboxing_link_id: string;
                  sender_alias: string;
                  reply_message: string;
                  created_at: string;
                }> | null;
                error: { code?: string; message?: string } | null;
              }>;
            };
          };
        };
      };
    })
      .from("unboxing_replies")
      .select("id, unboxing_link_id, sender_alias, reply_message, created_at")
      .in("unboxing_link_id", giftIds)
      .eq("recipient_user_id", viewerUserId)
      .order("created_at", { ascending: true });

    if (!replyRes.error) {
      for (const r of replyRes.data ?? []) {
        const list = repliesByGift.get(r.unboxing_link_id) ?? [];
        list.push({
          id: r.id,
          sender_alias: r.sender_alias,
          reply_message: r.reply_message,
          created_at: r.created_at,
        });
        repliesByGift.set(r.unboxing_link_id, list);
      }
    }
  }

  const nowMs = Date.now();
  const serverNow = new Date(nowMs).toISOString();

  // Never read global unboxing_links.status / first_opened_at / replied_at for recipients!
  const gifts: PublicChristmasGift[] = rawGifts.map((g) => {
    const recipientState = giftStateMap.get(g.id);
    const statusForViewer = recipientState?.status ?? "not_opened";
    const isUnlockedByTime = !g.unlock_at || Date.parse(g.unlock_at) <= nowMs;
    const isRevealedForViewer =
      statusForViewer === "opened" || statusForViewer === "replied";
    return {
      id: g.id,
      recipient_label: g.recipient_label,
      // Strict server-side masking: NEVER send gift_message while locked or unrevealed for THIS recipient
      gift_message: isUnlockedByTime && isRevealedForViewer ? g.gift_message : null,
      unlock_at: g.unlock_at,
      status: statusForViewer,
      is_unlocked: isUnlockedByTime,
      first_opened_at: recipientState?.first_opened_at ?? null,
      replied_at: recipientState?.replied_at ?? null,
      created_at: g.created_at,
      replies: repliesByGift.get(g.id) ?? [],
    };
  });

  // Strip private internal user UUIDs while keeping non-sensitive "owner" marker
  const publicAwards: FriendshipAwardRow[] = awardsRes.awards.map((a) => ({
    ...a,
    owner_id: "",
    sender_user_id: ownerId && a.sender_user_id === ownerId ? "owner" : null,
  }));

  const publicDecorations: VirtualTreeDecorationRow[] =
    virtualTreeRes.decorations.map((d) => ({
      ...d,
      author_user_id: ownerId && d.author_user_id === ownerId ? "owner" : null,
    }));

  return {
    unsaidNotes,
    virtualTreeConfig: virtualTreeRes.config,
    virtualTreeDecorations: publicDecorations,
    awards: publicAwards,
    gifts,
    serverNow,
  };
}
