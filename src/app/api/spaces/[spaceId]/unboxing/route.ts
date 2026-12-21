import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import { getOwnerSpace } from "@/lib/spaces";
import { generateShareCode } from "@/lib/passcode";
import { unboxingLinkCreateSchema } from "@/lib/safety/moderation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  isMissingMigration0007Error,
  listOwnerUnboxingLinksWithReplies,
} from "@/lib/christmas-features";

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
    if (!space || space.edition !== "christmas") {
      return jsonError("Christmas space not found.", 404);
    }

    const { links, migrationMissing } = await listOwnerUnboxingLinksWithReplies(
      space.id,
      session.user.id,
      space.share_code
    );

    if (migrationMissing) {
      return jsonError(
        "Christmas Unboxing tracking tables require migration 0007.",
        503
      );
    }

    return jsonOk({ links });
  } catch {
    return jsonError("Unable to load Unboxing updates right now.", 503);
  }
}

export async function POST(
  request: Request,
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
    if (!space || space.edition !== "christmas") {
      return jsonError("Christmas space not found.", 404);
    }

    const parsed = await parseJsonBody(request, unboxingLinkCreateSchema);
    if (!parsed.ok) {
      return parsed.response;
    }

    const admin = createSupabaseAdminClient();
    const { data: link, error } = await admin
      .from("unboxing_links")
      .insert({
        space_id: space.id,
        owner_id: session.user.id,
        edition: "christmas",
        recipient_label: parsed.data.recipient_label,
        link_token: generateShareCode(),
        is_default: false,
      })
      .select("*")
      .maybeSingle();

    if (isMissingMigration0007Error(error)) {
      return jsonError(
        "Christmas Unboxing tracking tables require migration 0007.",
        503
      );
    }
    if (error || !link) {
      return jsonError("Unable to create Unboxing link.", 400);
    }

    return jsonOk({ link: { ...link, replies: [] } }, 201);
  } catch {
    return jsonError("Unable to create Unboxing link right now.", 503);
  }
}
