import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import {
  isMissingMigration0011Error,
  receivedWishPatchSchema,
  type ReceivedWishRow,
} from "@/lib/received-wishes";

const uuidSchema = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ wishId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { wishId } = await context.params;
    if (!uuidSchema.safeParse(wishId).success) {
      return jsonError("Invalid wish identifier.", 400);
    }

    const parsed = await parseJsonBody(request, receivedWishPatchSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const { data: wish, error } = await (session.supabase as unknown as {
      from: (t: string) => {
        update: (p: { is_read: boolean }) => {
          eq: (c: string, v: string) => {
            eq: (c2: string, v2: string) => {
              select: (cols: string) => {
                maybeSingle: () => Promise<{
                  data: ReceivedWishRow | null;
                  error: { code?: string; message?: string } | null;
                }>;
              };
            };
          };
        };
      };
    })
      .from("received_wishes")
      .update({ is_read: parsed.data.is_read })
      .eq("id", wishId)
      .eq("owner_id", session.user.id)
      .select(
        "id, space_id, owner_id, edition, sender_name, category, message, is_read, created_at"
      )
      .maybeSingle();

    if (isMissingMigration0011Error(error)) {
      return jsonError("Received Wishes requires migration 0011.", 503);
    }
    if (error || !wish) {
      return jsonError("Wish not found.", 404);
    }

    return jsonOk({ wish });
  } catch {
    return jsonError("Unable to update wish right now.", 503);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ wishId: string }> }
) {
  try {
    const session = await getAuthenticatedSession();
    if (!session) {
      return jsonError("Authentication required.", 401);
    }

    const { wishId } = await context.params;
    if (!uuidSchema.safeParse(wishId).success) {
      return jsonError("Invalid wish identifier.", 400);
    }

    const { data: deleted, error } = await (session.supabase as unknown as {
      from: (t: string) => {
        delete: () => {
          eq: (c: string, v: string) => {
            eq: (c2: string, v2: string) => {
              select: (cols: string) => {
                maybeSingle: () => Promise<{
                  data: { id: string } | null;
                  error: { code?: string; message?: string } | null;
                }>;
              };
            };
          };
        };
      };
    })
      .from("received_wishes")
      .delete()
      .eq("id", wishId)
      .eq("owner_id", session.user.id)
      .select("id")
      .maybeSingle();

    if (isMissingMigration0011Error(error)) {
      return jsonError("Received Wishes requires migration 0011.", 503);
    }
    if (error) {
      return jsonError("Unable to delete wish.", 400);
    }
    if (!deleted) {
      return jsonError("Wish not found.", 404);
    }

    return jsonOk({ deleted: true });
  } catch {
    return jsonError("Unable to delete wish right now.", 503);
  }
}
