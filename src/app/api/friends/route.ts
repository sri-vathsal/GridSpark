import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk } from "@/lib/http";
import { listFriendshipsForUser } from "@/lib/friendships";
import {
  listAnonymousVisitorsForOwner,
  listDiscoveredVisitorsForOwner,
} from "@/lib/visitors";

export async function GET() {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const [{ friends, migrationMissing }, visitorsRes, anonVisitorsRes] =
      await Promise.all([
        listFriendshipsForUser(session.user.id),
        listDiscoveredVisitorsForOwner(session.user.id),
        listAnonymousVisitorsForOwner(session.user.id),
      ]);

    return jsonOk({
      friends,
      visitors: visitorsRes.visitors,
      anonymousVisitors: anonVisitorsRes.anonymousVisitors,
      migrationPending: migrationMissing,
    });
  } catch {
    return jsonError("Unable to load friends right now.", 503);
  }
}
