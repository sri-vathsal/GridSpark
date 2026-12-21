import { getAuthenticatedSession } from "@/lib/profiles";
import { shareCodeSchema } from "@/lib/safety/moderation";
import { lookupPersonalInviteOwner } from "@/lib/friendships";
import { InviteAcceptClient } from "@/components/friends/InviteAcceptClient";

export const dynamic = "force-dynamic";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ inviteCode: string }>;
}) {
  const { inviteCode } = await params;
  const parsed = shareCodeSchema.safeParse(inviteCode);
  if (!parsed.success) {
    return (
      <InviteAcceptClient
        inviteCode={inviteCode}
        inviter={null}
        isAuthenticated={false}
        isSelf={false}
        migrationPending={false}
      />
    );
  }

  const [session, lookup] = await Promise.all([
    getAuthenticatedSession(),
    lookupPersonalInviteOwner(parsed.data),
  ]);

  return (
    <InviteAcceptClient
      inviteCode={parsed.data}
      inviter={lookup.owner}
      isAuthenticated={Boolean(session)}
      isSelf={Boolean(session && lookup.owner && session.user.id === lookup.owner.id)}
      migrationPending={lookup.migrationMissing}
    />
  );
}
