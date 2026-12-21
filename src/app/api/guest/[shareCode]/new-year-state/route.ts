import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateGuestRequest } from "@/lib/guest-guard";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";

const stateLoadSchema = z
  .object({
    passcode: z.string().trim().max(32).optional(),
  })
  .strict();

/**
 * Loads the latest persisted, sanitized New Year 2027 shared workspace state.
 * Never exposes: `passcode_hash`, `owner_id`, Bestie `correctIndex`, Bestie `answers`,
 * hidden submissions (`is_hidden = true`), or private resolutions (`is_private = true`).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  const { shareCode } = await context.params;
  const parsed = await parseJsonBody(request, stateLoadSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const guard = await validateGuestRequest({
    request,
    shareCode,
    scope: "guest:new_year_state_read",
    windowSeconds: 60,
    maxRequests: 40,
    expectedEdition: "new-year",
    passcode: parsed.data.passcode,
    requirePasscode: true,
    requireAcceptingResponses: false,
  });

  if (!guard.ok) {
    return guard.response;
  }

  const admin = createSupabaseAdminClient();
  const [quizRes, boardRes, resolutionsRes] = await Promise.all([
    admin
      .from("bestie_quizzes")
      .select("id, title, questions, updated_at")
      .eq("space_id", guard.space.id)
      .eq("owner_id", guard.space.owner_id)
      .maybeSingle(),
    admin
      .from("prediction_bingo_boards")
      .select("id, grid_size, tiles, updated_at")
      .eq("space_id", guard.space.id)
      .eq("owner_id", guard.space.owner_id)
      .maybeSingle(),
    admin
      .from("resolutions")
      .select("id, title, category, is_completed, sort_order, created_at")
      .eq("space_id", guard.space.id)
      .eq("owner_id", guard.space.owner_id)
      .eq("is_private", false)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(100),
  ]);

  if (quizRes.error || boardRes.error || resolutionsRes.error) {
    return jsonError("Unable to load the latest workspace state right now.", 500);
  }

  const quiz = quizRes.data ?? null;
  const board = boardRes.data ?? null;

  const [attemptsRes, stampsRes] = await Promise.all([
    quiz
      ? admin
          .from("bestie_attempts")
          .select("id, guest_name, score, total_questions, created_at")
          .eq("quiz_id", quiz.id)
          .eq("owner_id", guard.space.owner_id)
          .eq("is_hidden", false)
          .order("created_at", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [], error: null }),
    board
      ? admin
          .from("prediction_bingo_stamps")
          .select("id, guest_alias, selected_indices, custom_prediction, created_at")
          .eq("board_id", board.id)
          .eq("owner_id", guard.space.owner_id)
          .eq("is_hidden", false)
          .order("created_at", { ascending: false })
          .limit(100)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (attemptsRes.error || stampsRes.error) {
    return jsonError("Unable to load saved responses right now.", 500);
  }

  return jsonOk({
    bestieQuiz: quiz
      ? {
          id: quiz.id,
          title: quiz.title,
          updated_at: quiz.updated_at,
          questions: quiz.questions.map(({ prompt, options }) => ({
            prompt,
            options,
          })),
        }
      : null,
    bestieAttempts: attemptsRes.data ?? [],
    bingoBoard: board
      ? {
          id: board.id,
          grid_size: board.grid_size,
          tiles: board.tiles,
          updated_at: board.updated_at,
        }
      : null,
    bingoStamps: stampsRes.data ?? [],
    publicResolutions: resolutionsRes.data ?? [],
  });
}
