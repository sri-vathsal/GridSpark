import { getAuthenticatedDashboardBootstrap } from "@/lib/dashboard-loader";
import { DashboardAuthGuard } from "@/components/dashboard/DashboardAuthGuard";
import { FriendsHubClient } from "@/components/friends/FriendsHubClient";
import {
  getOrCreatePersonalInvite,
  listFriendshipsForUser,
} from "@/lib/friendships";
import {
  listAnonymousVisitorsForOwner,
  listDiscoveredVisitorsForOwner,
} from "@/lib/visitors";

export const dynamic = "force-dynamic";

export default async function FriendsPage() {
  const data = await getAuthenticatedDashboardBootstrap();

  if (!data) {
    return (
      <DashboardAuthGuard
        title="Sign in to Open My Friends"
        nextPath="/friends"
      />
    );
  }

  const [inviteRes, friendsRes, visitorsRes, anonVisitorsRes] = await Promise.all([
    getOrCreatePersonalInvite(data.profile.id),
    listFriendshipsForUser(data.profile.id),
    listDiscoveredVisitorsForOwner(data.profile.id),
    listAnonymousVisitorsForOwner(data.profile.id),
  ]);

  return (
    <FriendsHubClient
      profile={data.profile}
      initialInviteCode={inviteRes.invite?.invite_code ?? null}
      initialFriends={friendsRes.friends}
      initialVisitors={visitorsRes.visitors}
      initialAnonymousVisitors={anonVisitorsRes.anonymousVisitors}
      migrationPending={inviteRes.migrationMissing || friendsRes.migrationMissing}
    />
  );
}
