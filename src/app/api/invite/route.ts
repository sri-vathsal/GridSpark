import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk } from "@/lib/http";
import {
  getOrCreatePersonalInvite,
  listFriendshipsForUser,
} from "@/lib/friendships";

export async function GET() {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const [inviteRes, friendsRes] = await Promise.all([
      getOrCreatePersonalInvite(session.user.id),
      listFriendshipsForUser(session.user.id),
    ]);

    if (inviteRes.migrationMissing || friendsRes.migrationMissing) {
      return jsonOk({
        inviteCode: null,
        pendingCount: 0,
        acceptedCount: 0,
        friends: [],
        migrationPending: true,
      });
    }

    if (!inviteRes.invite) {
      return jsonError("Unable to load personal invitation link.", 503);
    }

    const pendingCount = friendsRes.friends.filter(
      (f) => f.status === "pending"
    ).length;
    const acceptedCount = friendsRes.friends.filter(
      (f) => f.status === "accepted"
    ).length;

    return jsonOk({
      inviteCode: inviteRes.invite.invite_code,
      pendingCount,
      acceptedCount,
      friends: friendsRes.friends,
      migrationPending: false,
    });
  } catch {
    return jsonError("Unable to load personal invitation link right now.", 503);
  }
}
