import "server-only";
import { cache } from "react";
import { getAuthenticatedSession, toDomainProfile } from "@/lib/profiles";
import { listOwnerSpaces } from "@/lib/spaces";
import type { NotificationRow } from "@/types/database";
import type { Profile, SafeOwnerSpace } from "@/types/domain";

export interface DashboardBootstrapData {
  profile: Profile;
  spaces: SafeOwnerSpace[];
  notifications: NotificationRow[];
  unreadCount: number;
  hasMoreNotifications: boolean;
}

export const getAuthenticatedDashboardBootstrap = cache(
  async (): Promise<DashboardBootstrapData | null> => {
    const session = await getAuthenticatedSession();
    if (!session) {
      return null;
    }

    const [{ data: spaces }, notifListRes, unreadRes] = await Promise.all([
      listOwnerSpaces(session.supabase, session.user.id),
      session.supabase
        .from("notifications")
        .select(
          "id, user_id, edition, feature_key, title, body, is_read, created_at",
          { count: "exact" }
        )
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false })
        .range(0, 9),
      session.supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", session.user.id)
        .eq("is_read", false),
    ]);

    const totalNotifs = notifListRes.count ?? 0;
    const notifications = notifListRes.data ?? [];

    return {
      profile: toDomainProfile(session.profile),
      spaces,
      notifications,
      unreadCount: unreadRes.count ?? 0,
      hasMoreNotifications: notifications.length < totalNotifs,
    };
  }
);
