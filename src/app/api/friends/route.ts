import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk } from "@/lib/http";
import { listFriendshipsForUser } from "@/lib/friendships";

export async function GET() {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { friends, migrationMissing } = await listFriendshipsForUser(
      session.user.id
    );

    return jsonOk({
      friends,
      migrationPending: migrationMissing,
    });
  } catch {
    return jsonError("Unable to load friends right now.", 503);
  }
}
