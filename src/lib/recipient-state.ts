import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export interface RecipientUnsaidState {
  entry_id: string;
  is_opened: boolean;
  opened_at: string | null;
  open_count: number;
}

export interface RecipientGiftState {
  gift_id: string;
  status: "not_opened" | "opened" | "replied";
  first_opened_at: string | null;
  replied_at: string | null;
  open_count: number;
}

type LooseAdmin = {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: string) => {
        eq: (col2: string, val2: string) => Promise<{
          data: unknown[] | null;
          error: { code?: string; message?: string } | null;
        }>;
      };
    };
  };
  rpc: (
    fn: string,
    args: Record<string, unknown>
  ) => Promise<{
    data: unknown[] | null;
    error: { code?: string; message?: string } | null;
  }>;
};

function getLooseAdmin(): LooseAdmin {
  return createSupabaseAdminClient() as unknown as LooseAdmin;
}

export function isMissingMigration0013Error(
  err: { code?: string; message?: string } | null | undefined
): boolean {
  if (!err) return false;
  if (err.code === "42P01" || err.code === "PGRST205" || err.code === "42883" || err.code === "PGRST202") {
    return true;
  }
  const msg = (err.message ?? "").toLowerCase();
  return (
    msg.includes("recipient_unsaid_states") ||
    msg.includes("recipient_gift_states") ||
    msg.includes("record_recipient_")
  );
}

/**
 * Fetches per-recipient opened state for Unsaid Chapter notes.
 * Returns an empty map for new recipients or unauthenticated visitors so
 * every new recipient always gets a fresh sealed first-time experience.
 */
export async function getRecipientUnsaidStatesMap(
  spaceId: string,
  recipientUserId: string | null
): Promise<Map<string, RecipientUnsaidState>> {
  const map = new Map<string, RecipientUnsaidState>();
  if (!recipientUserId) return map;

  const { data, error } = await getLooseAdmin()
    .from("recipient_unsaid_states")
    .select("entry_id, is_opened, opened_at, open_count")
    .eq("space_id", spaceId)
    .eq("recipient_user_id", recipientUserId);

  if (error || !data) return map;
  for (const row of data as RecipientUnsaidState[]) {
    map.set(row.entry_id, row);
  }
  return map;
}

/**
 * Fetches per-recipient opened/replied state for Christmas Unboxing gifts.
 * Returns an empty map for new recipients or unauthenticated visitors.
 */
export async function getRecipientGiftStatesMap(
  spaceId: string,
  recipientUserId: string | null
): Promise<Map<string, RecipientGiftState>> {
  const map = new Map<string, RecipientGiftState>();
  if (!recipientUserId) return map;

  const { data, error } = await getLooseAdmin()
    .from("recipient_gift_states")
    .select("gift_id, status, first_opened_at, replied_at, open_count")
    .eq("space_id", spaceId)
    .eq("recipient_user_id", recipientUserId);

  if (error || !data) return map;
  for (const row of data as RecipientGiftState[]) {
    map.set(row.gift_id, row);
  }
  return map;
}

/**
 * Atomically records that `recipientUserId` opened an Unsaid Chapter note.
 * Never mutates global `christmas_entries.is_opened`.
 */
export async function recordRecipientUnsaidOpen(input: {
  spaceId: string;
  entryId: string;
  recipientUserId: string;
}): Promise<{
  ok: boolean;
  isFirstOpen: boolean;
  openedAt: string;
  openCount: number;
  migrationMissing?: boolean;
}> {
  const nowIso = new Date().toISOString();
  const { data, error } = await getLooseAdmin().rpc("record_recipient_unsaid_open", {
    p_space_id: input.spaceId,
    p_entry_id: input.entryId,
    p_recipient_user_id: input.recipientUserId,
  });

  if (isMissingMigration0013Error(error)) {
    return {
      ok: false,
      isFirstOpen: false,
      openedAt: nowIso,
      openCount: 1,
      migrationMissing: true,
    };
  }
  if (error || !Array.isArray(data) || data.length === 0) {
    return { ok: false, isFirstOpen: false, openedAt: nowIso, openCount: 1 };
  }

  const row = data[0] as {
    is_first_open?: boolean;
    opened_at?: string;
    open_count?: number;
  };
  return {
    ok: true,
    isFirstOpen: Boolean(row.is_first_open),
    openedAt: row.opened_at ?? nowIso,
    openCount: typeof row.open_count === "number" ? row.open_count : 1,
  };
}

/**
 * Atomically records that `recipientUserId` opened a Christmas Unboxing gift.
 * Never mutates global `unboxing_links.status` or `first_opened_at`.
 */
export async function recordRecipientGiftOpen(input: {
  spaceId: string;
  giftId: string;
  recipientUserId: string;
}): Promise<{
  ok: boolean;
  isFirstOpen: boolean;
  status: "opened" | "replied";
  firstOpenedAt: string;
  openCount: number;
  migrationMissing?: boolean;
}> {
  const nowIso = new Date().toISOString();
  const { data, error } = await getLooseAdmin().rpc("record_recipient_gift_open", {
    p_space_id: input.spaceId,
    p_gift_id: input.giftId,
    p_recipient_user_id: input.recipientUserId,
  });

  if (isMissingMigration0013Error(error)) {
    return {
      ok: false,
      isFirstOpen: false,
      status: "opened",
      firstOpenedAt: nowIso,
      openCount: 1,
      migrationMissing: true,
    };
  }
  if (error || !Array.isArray(data) || data.length === 0) {
    return {
      ok: false,
      isFirstOpen: false,
      status: "opened",
      firstOpenedAt: nowIso,
      openCount: 1,
    };
  }

  const row = data[0] as {
    is_first_open?: boolean;
    status?: "opened" | "replied";
    first_opened_at?: string;
    open_count?: number;
  };
  return {
    ok: true,
    isFirstOpen: Boolean(row.is_first_open),
    status: row.status === "replied" ? "replied" : "opened",
    firstOpenedAt: row.first_opened_at ?? nowIso,
    openCount: typeof row.open_count === "number" ? row.open_count : 1,
  };
}

/**
 * Atomically marks a gift as replied strictly for `recipientUserId`.
 */
export async function recordRecipientGiftReplied(input: {
  spaceId: string;
  giftId: string;
  recipientUserId: string;
}): Promise<{
  ok: boolean;
  firstOpenedAt: string;
  repliedAt: string;
  migrationMissing?: boolean;
}> {
  const nowIso = new Date().toISOString();
  const { data, error } = await getLooseAdmin().rpc("record_recipient_gift_replied", {
    p_space_id: input.spaceId,
    p_gift_id: input.giftId,
    p_recipient_user_id: input.recipientUserId,
  });

  if (isMissingMigration0013Error(error)) {
    return {
      ok: false,
      firstOpenedAt: nowIso,
      repliedAt: nowIso,
      migrationMissing: true,
    };
  }
  if (error || !Array.isArray(data) || data.length === 0) {
    return { ok: false, firstOpenedAt: nowIso, repliedAt: nowIso };
  }

  const row = data[0] as { first_opened_at?: string; replied_at?: string };
  return {
    ok: true,
    firstOpenedAt: row.first_opened_at ?? nowIso,
    repliedAt: row.replied_at ?? nowIso,
  };
}
