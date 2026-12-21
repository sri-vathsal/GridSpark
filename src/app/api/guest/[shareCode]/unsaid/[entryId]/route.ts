import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateGuestRequest } from "@/lib/guest-guard";
import { jsonError, jsonOk } from "@/lib/http";
import { isAutomatedPreviewOrBot } from "@/lib/crawler";

const uuidSchema = z.string().uuid();

export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string; entryId: string }> }
) {
  try {
    const { shareCode, entryId } = await context.params;
    if (!uuidSchema.safeParse(entryId).success) {
      return jsonError("Invalid note identifier.", 400);
    }

    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: "guest:unsaid:open",
      windowSeconds: 60,
      maxRequests: 30,
      expectedEdition: "christmas",
      requiredFeatureKey: "unsaid_chapter",
      requirePasscode: false,
      requireAcceptingResponses: false,
    });

    if (!guard.ok) {
      return guard.response;
    }

    const admin = createSupabaseAdminClient();
    const { data: entry, error } = await admin
      .from("christmas_entries")
      .select("id, space_id, message, is_opened, is_hidden, feature_key")
      .eq("id", entryId)
      .eq("space_id", guard.space.id)
      .eq("feature_key", "unsaid_chapter")
      .eq("is_hidden", false)
      .maybeSingle();

    if (error || !entry) {
      return jsonError("Note not found.", 404);
    }

    if (!entry.is_opened && !isAutomatedPreviewOrBot(request.headers)) {
      await admin
        .from("christmas_entries")
        .update({ is_opened: true })
        .eq("id", entry.id)
        .eq("space_id", guard.space.id);
    }

    return jsonOk({
      opened: true,
      is_opened: true,
      message: entry.message,
    });
  } catch {
    return jsonError("Unable to open this note right now.", 503);
  }
}

export async function PATCH() {
  return jsonError("Only the workspace owner can edit notes.", 403);
}

export async function DELETE() {
  return jsonError("Only the workspace owner can delete notes.", 403);
}
