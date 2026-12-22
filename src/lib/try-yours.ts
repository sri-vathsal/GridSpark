import type { SeasonalEdition } from "@/types/domain";
import { shareCodeSchema } from "@/lib/safety/moderation";

/**
 * Builds the authenticated workspace-creation destination for a visitor
 * who clicked "Try Yours" on a shared GridSpark workspace.
 */
export function buildTryYoursCreationPath(
  edition: SeasonalEdition,
  fromShareCode?: string | null
): string {
  const basePath =
    edition === "christmas" ? "/dashboard/christmas" : "/dashboard/new-year";
  const params = new URLSearchParams({ try_yours: "1" });
  const parsedFrom = shareCodeSchema.safeParse(fromShareCode ?? "");
  if (parsedFrom.success) {
    params.set("from", parsedFrom.data);
  }
  return `${basePath}?${params.toString()}`;
}

/**
 * Resolves the exact href for the "Try Yours" CTA:
 * - Authenticated visitors go straight to edition-matched workspace creation.
 * - Unauthenticated visitors go to /auth/login with edition + next preserved.
 */
export function buildTryYoursActionHref(
  edition: SeasonalEdition,
  fromShareCode: string | null | undefined,
  isAuthenticated: boolean
): string {
  const creationPath = buildTryYoursCreationPath(edition, fromShareCode);
  if (isAuthenticated) {
    return creationPath;
  }
  const loginParams = new URLSearchParams({
    edition,
    next: creationPath,
  });
  return `/auth/login?${loginParams.toString()}`;
}
