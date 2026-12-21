import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { spaceCreateSchema } from "@/lib/safety/moderation";
import { createOwnerSpace, listOwnerSpaces } from "@/lib/spaces";

export async function GET() {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { data, error } = await listOwnerSpaces(
      session.supabase,
      session.user.id
    );
    if (error) {
      return jsonError(error, 500);
    }

    return jsonOk({ spaces: data });
  } catch {
    return jsonError(
      "Unable to reach the workspace service right now. Please try again.",
      503
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const parsed = await parseJsonBody(request, spaceCreateSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const result = await createOwnerSpace(
      session.supabase,
      session.user.id,
      parsed.data
    );

    if (!result.ok) {
      return jsonError(result.message, result.status);
    }

    return jsonOk({ space: result.space }, 201);
  } catch {
    return jsonError(
      "Unable to create workspace right now. Please try again.",
      503
    );
  }
}
