import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk } from "@/lib/http";
import { deleteAnonymousVisitorForOwner } from "@/lib/visitors";

const uuidSchema = z.string().uuid();

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ visitorId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { visitorId } = await context.params;
    if (!uuidSchema.safeParse(visitorId).success) {
      return jsonError("Invalid visitor identifier.", 400);
    }

    const kind = new URL(_request.url).searchParams.get("kind");
    if (kind === "anon") {
      const removed = await deleteAnonymousVisitorForOwner(
        session.user.id,
        visitorId
      );
      if (!removed) {
        return jsonError("Anonymous visitor entry not found.", 404);
      }
      return jsonOk({ removed: true });
    }

    // Strict owner-scoped deletion via user-authenticated RLS client
    const { data, error } = await (session.supabase as unknown as {
      from: (t: string) => {
        delete: () => {
          eq: (c: string, v: string) => {
            eq: (c2: string, v2: string) => {
              select: (cols: string) => {
                maybeSingle: () => Promise<{
                  data: { id: string } | null;
                  error: { message?: string } | null;
                }>;
              };
            };
          };
        };
      };
    })
      .from("link_visitors")
      .delete()
      .eq("id", visitorId)
      .eq("owner_id", session.user.id)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      return jsonError("Visitor entry not found.", 404);
    }

    return jsonOk({ removed: true });
  } catch {
    return jsonError("Unable to remove visitor entry right now.", 503);
  }
}
