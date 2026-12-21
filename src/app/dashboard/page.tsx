import { redirect } from "next/navigation";
import {
  christmasFeatureKeySchema,
  newYearFeatureKeySchema,
  seasonalEditionSchema,
  shareCodeSchema,
} from "@/lib/safety/moderation";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    edition?: string;
    feature?: string;
    join?: string;
    space?: string;
  }>;
}) {
  const params = await searchParams;

  const parsedEdition = seasonalEditionSchema.safeParse(params.edition ?? "");
  if (parsedEdition.success) {
    const query = new URLSearchParams();
    if (params.space) query.set("space", params.space);
    if (parsedEdition.data === "christmas") {
      if (params.feature === "virtual_christmas_tree") {
        query.set("feature", "virtual_christmas_tree");
      } else if (christmasFeatureKeySchema.safeParse(params.feature ?? "").success) {
        query.set("feature", params.feature!);
      }
      if (shareCodeSchema.safeParse(params.join ?? "").success) {
        query.set("join", params.join!);
      }
      const qs = query.toString();
      redirect(qs ? `/dashboard/christmas?${qs}` : "/dashboard/christmas");
    }

    if (newYearFeatureKeySchema.safeParse(params.feature ?? "").success) {
      query.set("feature", params.feature!);
    }
    const qs = query.toString();
    redirect(qs ? `/dashboard/new-year?${qs}` : "/dashboard/new-year");
  }

  // Direct Christmas invite code links straight to Christmas Workspace
  const parsedJoin = shareCodeSchema.safeParse(params.join ?? "");
  if (parsedJoin.success) {
    redirect(`/dashboard/christmas?join=${encodeURIComponent(parsedJoin.data)}`);
  }

  // Separate Dashboard page removed — redirect old bookmarks to the split-screen homepage
  redirect("/");
}
