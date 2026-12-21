import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateGuestRequest } from "@/lib/guest-guard";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";

const quizLoadSchema = z
  .object({
    passcode: z.string().trim().max(32).optional(),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  const { shareCode } = await context.params;
  const parsed = await parseJsonBody(request, quizLoadSchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const guard = await validateGuestRequest({
    request,
    shareCode,
    scope: "guest:bestie_quiz_read",
    windowSeconds: 60,
    maxRequests: 30,
    expectedEdition: "new-year",
    requiredFeatureKey: "bestie_check",
    passcode: parsed.data.passcode,
    requirePasscode: true,
    requireAcceptingResponses: false,
  });

  if (!guard.ok) {
    return guard.response;
  }

  const admin = createSupabaseAdminClient();
  const { data: quiz, error } = await admin
    .from("bestie_quizzes")
    .select("id, title, questions")
    .eq("space_id", guard.space.id)
    .eq("owner_id", guard.space.owner_id)
    .maybeSingle();

  if (error || !quiz) {
    return jsonError("Bestie Check quiz has not been published yet.", 404);
  }

  return jsonOk({
    quiz: {
      id: quiz.id,
      title: quiz.title,
      questions: quiz.questions.map(({ prompt, options }) => ({
        prompt,
        options,
      })),
    },
  });
}
