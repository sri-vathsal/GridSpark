import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { bingoBoardWriteSchema } from "@/lib/safety/moderation";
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

  const { data: board } = await session.supabase
    .from("prediction_bingo_boards")
    .select(
      "id, space_id, owner_id, edition, grid_size, tiles, created_at, updated_at"
    )
    .eq("space_id", spaceId)
    .eq("owner_id", session.user.id)
    .maybeSingle();

  return jsonOk({ board: board ?? null });
}

export async function PUT(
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
      "Prediction Bingo belongs exclusively to New Year spaces.",
      400
    );
  }

  const parsed = await parseJsonBody(request, bingoBoardWriteSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  if (parsed.data.expected_updated_at) {
    const { data: currentBoard } = await session.supabase
      .from("prediction_bingo_boards")
      .select("updated_at")
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id)
      .maybeSingle();

    if (
      currentBoard?.updated_at &&
      Date.parse(currentBoard.updated_at) !==
        Date.parse(parsed.data.expected_updated_at)
    ) {
      return jsonError(
        "This Bingo board was updated in another tab or session. Click Refresh to load the latest version before saving.",
        409
      );
    }
  }

  const { data: board, error } = await session.supabase
    .from("prediction_bingo_boards")
    .upsert(
      {
        space_id: space.id,
        owner_id: session.user.id,
        edition: "new-year",
        grid_size: 4,
        tiles: parsed.data.tiles,
      },
      { onConflict: "space_id" }
    )
    .select(
      "id, space_id, owner_id, edition, grid_size, tiles, created_at, updated_at"
    )
    .maybeSingle();

  if (error || !board) {
    return jsonError("Unable to save Prediction Bingo board.", 400);
  }

  return jsonOk({ board });
}
