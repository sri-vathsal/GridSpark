import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { resolutionCreateSchema } from "@/lib/safety/moderation";
import { getOwnerSpace } from "@/lib/spaces";

const uuidSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ spaceId: string }> }
) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { spaceId } = await context.params;
  if (!uuidSchema.safeParse(spaceId).success) {
    return jsonError("Invalid space identifier.", 400);
  }

  const space = await getOwnerSpace(
    session.supabase,
    session.user.id,
    spaceId
  );
  if (!space) {
    return jsonError("Space not found.", 404);
  }
  if (space.edition !== "new-year") {
    return jsonError(
      "2027 Resolutions belong exclusively to New Year spaces.",
      400
    );
  }

  const { data: resolutions, error } = await session.supabase
    .from("resolutions")
    .select(
      "id, space_id, owner_id, edition, title, category, is_completed, is_private, sort_order, created_at, updated_at"
    )
    .eq("space_id", space.id)
    .eq("owner_id", session.user.id)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    return jsonError("Unable to load resolutions.", 500);
  }

  return jsonOk({ resolutions: resolutions ?? [] });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ spaceId: string }> }
) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { spaceId } = await context.params;
  if (!uuidSchema.safeParse(spaceId).success) {
    return jsonError("Invalid space identifier.", 400);
  }

  const space = await getOwnerSpace(
    session.supabase,
    session.user.id,
    spaceId
  );
  if (!space) {
    return jsonError("Space not found.", 404);
  }
  if (space.edition !== "new-year") {
    return jsonError(
      "2027 Resolutions belong exclusively to New Year spaces.",
      400
    );
  }

  const parsed = await parseJsonBody(request, resolutionCreateSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const { data: resolution, error } = await session.supabase
    .from("resolutions")
    .insert({
      space_id: space.id,
      owner_id: session.user.id,
      edition: "new-year",
      title: parsed.data.title,
      category: parsed.data.category,
      is_private: parsed.data.is_private,
      sort_order: parsed.data.sort_order,
    })
    .select(
      "id, space_id, owner_id, edition, title, category, is_completed, is_private, sort_order, created_at, updated_at"
    )
    .maybeSingle();

  if (error || !resolution) {
    return jsonError("Unable to create resolution.", 400);
  }

  return jsonOk({ resolution }, 201);
}
