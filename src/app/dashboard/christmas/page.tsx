import { z } from "zod";
import { getAuthenticatedDashboardBootstrap } from "@/lib/dashboard-loader";
import { DashboardAuthGuard } from "@/components/dashboard/DashboardAuthGuard";
import { EditionWorkspaceClient } from "@/components/dashboard/EditionWorkspaceClient";
import { shareCodeSchema } from "@/lib/safety/moderation";
import type { ChristmasSubTabKey } from "@/types/domain";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();
const activeChristmasTabSchema = z.enum([
  "unsaid_chapter",
  "virtual_christmas_tree",
  "friendship_awards",
  "christmas_unboxing",
]);

export default async function ChristmasWorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{
    space?: string;
    feature?: string;
    join?: string;
    try_yours?: string;
    from?: string;
  }>;
}) {
  const params = await searchParams;
  const parsedJoin = shareCodeSchema.safeParse(params.join ?? "");
  const initialJoinCode = parsedJoin.success ? parsedJoin.data : undefined;

  const parsedSpace = uuidSchema.safeParse(params.space ?? "");
  const initialSpaceId = parsedSpace.success ? parsedSpace.data : undefined;

  const parsedFeat = activeChristmasTabSchema.safeParse(params.feature ?? "");
  const initialChristmasTab: ChristmasSubTabKey | undefined = parsedFeat.success
    ? parsedFeat.data
    : undefined;

  const initialTryYours = params.try_yours === "1";
  const parsedFrom = shareCodeSchema.safeParse(params.from ?? "");
  const initialFromShareCode = parsedFrom.success ? parsedFrom.data : undefined;

  const data = await getAuthenticatedDashboardBootstrap();

  if (!data) {
    const query = new URLSearchParams();
    if (initialSpaceId) query.set("space", initialSpaceId);
    if (initialChristmasTab) query.set("feature", initialChristmasTab);
    if (initialJoinCode) query.set("join", initialJoinCode);
    if (initialTryYours) query.set("try_yours", "1");
    if (initialFromShareCode) query.set("from", initialFromShareCode);
    const qs = query.toString();

    return (
      <DashboardAuthGuard
        title="Sign in to Open Your Christmas Workspace"
        nextPath={qs ? `/dashboard/christmas?${qs}` : "/dashboard/christmas"}
      />
    );
  }

  return (
    <EditionWorkspaceClient
      edition="christmas"
      profile={data.profile}
      initialAllSpaces={data.spaces}
      initialSpaceId={initialSpaceId}
      initialChristmasTab={initialChristmasTab}
      initialJoinCode={initialJoinCode}
      initialTryYours={initialTryYours}
      initialFromShareCode={initialFromShareCode}
    />
  );
}
