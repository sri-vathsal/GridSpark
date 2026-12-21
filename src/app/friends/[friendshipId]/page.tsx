import { z } from "zod";
import Link from "next/link";
import { getAuthenticatedDashboardBootstrap } from "@/lib/dashboard-loader";
import { DashboardAuthGuard } from "@/components/dashboard/DashboardAuthGuard";
import { FriendWorkspaceClient } from "@/components/friends/FriendWorkspaceClient";
import { getFriendshipWorkspaceContext } from "@/lib/friendships";
import type { SeasonalEdition } from "@/types/domain";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

export default async function FriendWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ friendshipId: string }>;
  searchParams: Promise<{ edition?: string }>;
}) {
  const { friendshipId } = await params;
  const query = await searchParams;
  const initialEdition: SeasonalEdition =
    query.edition === "new-year" ? "new-year" : "christmas";

  const data = await getAuthenticatedDashboardBootstrap();
  if (!data) {
    return (
      <DashboardAuthGuard
        title="Sign in to Open This Friend Workspace"
        nextPath={`/friends/${encodeURIComponent(friendshipId)}`}
      />
    );
  }

  if (!uuidSchema.safeParse(friendshipId).success) {
    return (
      <section className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl italic text-white">
          Invalid Workspace Link
        </h1>
        <Link
          href="/friends"
          className="inline-flex rounded-full border border-white/20 px-5 py-2 text-xs text-white hover:bg-white/10"
        >
          Back to My Friends
        </Link>
      </section>
    );
  }

  const res = await getFriendshipWorkspaceContext(data.profile.id, friendshipId);
  if (!res.ok) {
    return (
      <section className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl italic text-white">
          {res.status === 404 ? "Workspace Not Found" : "Workspace Unavailable"}
        </h1>
        <p className="text-sm text-slate-300">{res.message}</p>
        <Link
          href="/friends"
          className="inline-flex rounded-full border border-white/20 px-5 py-2 text-xs text-white hover:bg-white/10"
        >
          Back to My Friends
        </Link>
      </section>
    );
  }

  return (
    <FriendWorkspaceClient
      profile={data.profile}
      workspace={res.context}
      initialEdition={initialEdition}
    />
  );
}
