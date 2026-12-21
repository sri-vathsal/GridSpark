import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateGuestRequest } from "@/lib/guest-guard";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { bestieAttemptSubmissionSchema } from "@/lib/safety/moderation";
import { notifySpaceOwner } from "@/lib/spaces";

export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  const { shareCode } = await context.params;
  const parsed = await parseJsonBody(request, bestieAttemptSubmissionSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const guard = await validateGuestRequest({
    request,
    shareCode,
    scope: "guest:bestie_attempt",
    windowSeconds: 60,
    maxRequests: 10,
    expectedEdition: "new-year",
    requiredFeatureKey: "bestie_check",
    passcode: parsed.data.passcode,
    requirePasscode: true,
    requireAcceptingResponses: true,
  });

  if (!guard.ok) {
    return guard.response;
  }

  const admin = createSupabaseAdminClient();
  const { data: quiz, error: quizErr } = await admin
    .from("bestie_quizzes")
    .select("id, questions")
    .eq("space_id", guard.space.id)
    .eq("owner_id", guard.space.owner_id)
    .maybeSingle();

  if (quizErr || !quiz) {
    return jsonError("Bestie Check quiz has not been published yet.", 404);
  }

  if (parsed.data.answers.length !== quiz.questions.length) {
    return jsonError(
      `Please answer all ${quiz.questions.length} question(s).`,
      400
    );
  }

  // Score and total_questions are computed authoritatively by validate_bestie_attempt() trigger
  const { data: attempt, error: insertErr } = await admin
    .from("bestie_attempts")
    .insert({
      quiz_id: quiz.id,
      owner_id: guard.space.owner_id,
      guest_name: parsed.data.guest_name,
      answers: parsed.data.answers,
    })
    .select("id, score, total_questions, created_at")
    .maybeSingle();

  if (insertErr || !attempt) {
    return jsonError("Unable to submit your Bestie Check answers.", 400);
  }

  await notifySpaceOwner({
    userId: guard.space.owner_id,
    edition: "new-year",
    featureKey: "bestie_check",
    title: "New Bestie Check score",
    body: `${parsed.data.guest_name} scored ${attempt.score}/${attempt.total_questions} on your Bestie Check.`,
  });

  return jsonOk(
    {
      ok: true,
      attempt: {
        id: attempt.id,
        guest_name: parsed.data.guest_name,
        score: attempt.score,
        total_questions: attempt.total_questions,
        created_at: attempt.created_at,
      },
    },
    201
  );
}
