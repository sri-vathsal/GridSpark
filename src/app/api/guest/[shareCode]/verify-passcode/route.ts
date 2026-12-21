import { z } from "zod";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { validateGuestRequest } from "@/lib/guest-guard";

const passcodeBodySchema = z
  .object({
    passcode: z.string().trim().min(1, "Please enter the passcode.").max(32),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  const { shareCode } = await context.params;
  const parsed = await parseJsonBody(request, passcodeBodySchema);
  if (!parsed.ok) {
    return parsed.response;
  }

  const guard = await validateGuestRequest({
    request,
    shareCode,
    scope: "guest:verify_passcode",
    windowSeconds: 60,
    maxRequests: 10,
    passcode: parsed.data.passcode,
    requirePasscode: true,
    requireAcceptingResponses: false,
  });

  if (!guard.ok) {
    return guard.response;
  }

  if (!guard.space) {
    return jsonError("Share page not found.", 404);
  }

  return jsonOk({ verified: true });
}
