import { z } from "zod";
import { getAuthenticatedDashboardBootstrap } from "@/lib/dashboard-loader";
import { DashboardAuthGuard } from "@/components/dashboard/DashboardAuthGuard";
import { EditionWorkspaceClient } from "@/components/dashboard/EditionWorkspaceClient";
import { newYearFeatureKeySchema, shareCodeSchema } from "@/lib/safety/moderation";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

export default async function NewYearWorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{
    space?: string;
    feature?: string;
    try_yours?: string;
    from?: string;
  }>;
}) {
  const params = await searchParams;
  const parsedSpace = uuidSchema.safeParse(params.space ?? "");
  const initialSpaceId = parsedSpace.success ? parsedSpace.data : undefined;

  const parsedFeat = newYearFeatureKeySchema.safeParse(params.feature ?? "");
  const initialNewYearTab = parsedFeat.success ? parsedFeat.data : undefined;

  const initialTryYours = params.try_yours === "1";
  const parsedFrom = shareCodeSchema.safeParse(params.from ?? "");
  const initialFromShareCode = parsedFrom.success ? parsedFrom.data : undefined;

  const data = await getAuthenticatedDashboardBootstrap();

  if (!data) {
    const query = new URLSearchParams();
    if (initialSpaceId) query.set("space", initialSpaceId);
    if (initialNewYearTab) query.set("feature", initialNewYearTab);
    if (initialTryYours) query.set("try_yours", "1");
    if (initialFromShareCode) query.set("from", initialFromShareCode);
    const qs = query.toString();

    return (
      <DashboardAuthGuard
        title="Sign in to Open Your New Year Workspace"
        nextPath={qs ? `/dashboard/new-year?${qs}` : "/dashboard/new-year"}
      />
    );
  }

  return (
    <EditionWorkspaceClient
      edition="new-year"
      profile={data.profile}
      initialAllSpaces={data.spaces}
      initialSpaceId={initialSpaceId}
      initialNewYearTab={initialNewYearTab}
      initialTryYours={initialTryYours}
      initialFromShareCode={initialFromShareCode}
    />
  );
}
