import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { bestieQuizWriteSchema } from "@/lib/safety/moderation";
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

  const { data: quiz } = await session.supabase
    .from("bestie_quizzes")
    .select(
      "id, space_id, owner_id, edition, title, questions, created_at, updated_at"
    )
    .eq("space_id", spaceId)
    .eq("owner_id", session.user.id)
    .maybeSingle();

  return jsonOk({ quiz: quiz ?? null });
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
      "Bestie Check quizzes belong exclusively to New Year spaces.",
      400
    );
  }

  const parsed = await parseJsonBody(request, bestieQuizWriteSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  if (parsed.data.expected_updated_at) {
    const { data: currentQuiz } = await session.supabase
      .from("bestie_quizzes")
      .select("updated_at")
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id)
      .maybeSingle();

    if (
      currentQuiz?.updated_at &&
      Date.parse(currentQuiz.updated_at) !==
        Date.parse(parsed.data.expected_updated_at)
    ) {
      return jsonError(
        "This quiz was updated in another tab or session. Click Refresh to load the latest version before saving.",
        409
      );
    }
  }

  const { data: quiz, error } = await session.supabase
    .from("bestie_quizzes")
    .upsert(
      {
        space_id: space.id,
        owner_id: session.user.id,
        edition: "new-year",
        title: parsed.data.title,
        questions: parsed.data.questions,
      },
      { onConflict: "space_id" }
    )
    .select(
      "id, space_id, owner_id, edition, title, questions, created_at, updated_at"
    )
    .maybeSingle();

  if (error || !quiz) {
    return jsonError("Unable to save Bestie Check quiz.", 400);
  }

  return jsonOk({ quiz });
}
