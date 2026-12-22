import "server-only";
import { cache } from "react";
import { randomBytes } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import type { ProfileRow } from "@/types/database";
import type { Profile, SeasonalEdition } from "@/types/domain";
import {
  createSupabaseServerClient,
  type ServerSupabaseClient,
} from "@/lib/supabase/server";

const PROFILE_SELECT_COLUMNS =
  "id, username, display_name, avatar_url, student_tag, preferred_edition, is_premium, created_at, updated_at" as const;

export function toDomainProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    studentTag: row.student_tag,
    preferredEdition: row.preferred_edition,
    isPremium: row.is_premium,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function buildUsernameCandidate(user: User, attempt: number): string {
  if (attempt === 0) {
    const rawHandle =
      (typeof user.user_metadata?.username === "string" &&
        user.user_metadata.username) ||
      user.email?.split("@")[0] ||
      "user";
    let base = rawHandle
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "");
    if (!base) {
      base = "user";
    }
    const suffix = randomBytes(4).toString("hex");
    return `${base.slice(0, 14)}_${suffix}`;
  }

  return `u_${randomBytes(10).toString("hex")}`;
}

function deriveDisplayName(user: User): string {
  const candidates = [
    user.user_metadata?.display_name,
    user.user_metadata?.full_name,
    user.user_metadata?.name,
    user.email?.split("@")[0],
  ];
  for (const val of candidates) {
    if (typeof val === "string") {
      const trimmed = val.replace(/\s+/g, " ").trim().slice(0, 40);
      if (trimmed.length > 0) {
        return trimmed;
      }
    }
  }
  return "GridSpark Member";
}

function deriveAvatarUrl(user: User): string | null {
  const candidates = [
    user.user_metadata?.avatar_url,
    user.user_metadata?.picture,
  ];
  for (const val of candidates) {
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed.startsWith("https://") && trimmed.length <= 300) {
        return trimmed;
      }
    }
  }
  return null;
}

/**
 * Loads the authenticated user's profile row and idempotently bootstraps one
 * (with `is_premium` locked to `false` / omitted) if an older auth account lacks a row.
 * Also syncs an HTTPS Google/provider avatar URL if the profile has none yet.
 */
export async function ensureAuthenticatedProfile(
  supabase: ServerSupabaseClient,
  user: User,
  preferredEditionHint?: SeasonalEdition
): Promise<ProfileRow | null> {
  const { data: existing, error: selectErr } = await supabase
    .from("profiles")
    .select(PROFILE_SELECT_COLUMNS)
    .eq("id", user.id)
    .maybeSingle();

  const providerAvatar = deriveAvatarUrl(user);

  if (existing) {
    if (!existing.avatar_url && providerAvatar) {
      const { data: updated } = await supabase
        .from("profiles")
        .update({ avatar_url: providerAvatar })
        .eq("id", user.id)
        .select(PROFILE_SELECT_COLUMNS)
        .maybeSingle();
      if (updated) return updated;
    }
    return existing;
  }
  if (selectErr && selectErr.code !== "PGRST116") {
    return null;
  }

  const displayName = deriveDisplayName(user);
  const preferredEdition: SeasonalEdition = preferredEditionHint ?? "new-year";

  for (let attempt = 0; attempt < 6; attempt++) {
    const username = buildUsernameCandidate(user, attempt);
    const { data: inserted, error: insertErr } = await supabase
      .from("profiles")
      .insert({
        id: user.id,
        username,
        display_name: displayName,
        avatar_url: providerAvatar,
        preferred_edition: preferredEdition,
      })
      .select(PROFILE_SELECT_COLUMNS)
      .maybeSingle();

    if (inserted) {
      return inserted;
    }

    if (insertErr?.code === "23505") {
      const { data: afterRace } = await supabase
        .from("profiles")
        .select(PROFILE_SELECT_COLUMNS)
        .eq("id", user.id)
        .maybeSingle();
      if (afterRace) {
        return afterRace;
      }
      continue;
    }

    break;
  }

  return null;
}

export const getAuthenticatedSession = cache(
  async (): Promise<{
    supabase: ServerSupabaseClient;
    user: User;
    profile: ProfileRow;
  } | null> => {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return null;
    }

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) {
      return null;
    }

    const profile = await ensureAuthenticatedProfile(supabase, user);
    if (!profile) {
      return null;
    }

    return { supabase, user, profile };
  }
);
