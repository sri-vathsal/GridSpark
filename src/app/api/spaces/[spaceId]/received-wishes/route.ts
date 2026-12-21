import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk } from "@/lib/http";
import { getOwnerSpace } from "@/lib/spaces";
import {
  isMissingMigration0011Error,
  type ReceivedWishRow,
} from "@/lib/received-wishes";

const uuidSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ spaceId: string }> }
) {
  try {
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

    const { data, error } = await (session.supabase as unknown as {
      from: (t: string) => {
        select: (cols: string) => {
          eq: (c: string, v: string) => {
            eq: (c2: string, v2: string) => {
              order: (col: string, opts: { ascending: boolean }) => Promise<{
                data: ReceivedWishRow[] | null;
                error: { code?: string; message?: string } | null;
              }>;
            };
          };
        };
      };
    })
      .from("received_wishes")
      .select(
        "id, space_id, owner_id, edition, sender_name, category, message, is_read, created_at"
      )
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id)
      .order("created_at", { ascending: false });

    if (isMissingMigration0011Error(error)) {
      return jsonOk({
        wishes: [],
        totalCount: 0,
        unreadCount: 0,
        migrationPending: true,
      });
    }
    if (error) {
      return jsonError("Unable to load received wishes.", 500);
    }

    const wishes = data ?? [];
    const unreadCount = wishes.filter((w) => !w.is_read).length;

    return jsonOk({
      wishes,
      totalCount: wishes.length,
      unreadCount,
      migrationPending: false,
    });
  } catch {
    return jsonError("Unable to load received wishes right now.", 503);
  }
}
