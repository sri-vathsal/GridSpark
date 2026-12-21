import { z } from "zod";
import { getAuthenticatedSession } from "@/lib/profiles";
import { jsonError, jsonOk } from "@/lib/http";
import { getOwnerSpace } from "@/lib/spaces";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PREMIERE_VIDEO_BUCKET } from "@/lib/premiere-video";
import {
  getChristmasParticipantContext,
  listFriendshipAwards,
  listOwnerUnboxingLinksWithReplies,
  listVirtualTreeState,
} from "@/lib/christmas-features";

const uuidSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ spaceId: string }> }
) {
  const session = await getAuthenticatedSession();
  if (!session) {
    return jsonError("Authentication required.", 401);
  }

  const { spaceId } = await context.params;
  if (!uuidSchema.safeParse(spaceId).success) {
    return jsonError("Invalid space identifier.", 400);
  }

  // First check Christmas participant access (owner OR linked friend)
  const christmasAccess = await getChristmasParticipantContext(
    session.user.id,
    spaceId
  );

  if (christmasAccess.ok) {
    const { ctx } = christmasAccess;
    const isOwner = ctx.role === "owner";

    const admin = createSupabaseAdminClient();
    const [virtualTreeRes, awardsRes, entriesRes, unboxingRes] = await Promise.all([
      listVirtualTreeState(ctx.space.id),
      listFriendshipAwards(ctx.space.id),
      admin
        .from("christmas_entries")
        .select(
          "id, space_id, owner_id, edition, feature_key, sender_user_id, sender_alias, is_anonymous, message, payload, owner_guess, is_opened, is_hidden, created_at"
        )
        .eq("space_id", ctx.space.id)
        .eq("feature_key", "unsaid_chapter")
        .order("created_at", { ascending: false })
        .limit(200),
      isOwner
        ? listOwnerUnboxingLinksWithReplies(
            ctx.space.id,
            session.user.id,
            ctx.space.share_code
          )
        : Promise.resolve({ links: [], migrationMissing: false }),
    ]);

    if (entriesRes.error) {
      return jsonError("Unable to load Christmas inbox.", 500);
    }

    return jsonOk({
      edition: "christmas",
      role: ctx.role,
      // Private messages (Unsaid Chapter) are strictly scoped to friendship participants
      christmasEntries: entriesRes.data ?? [],
      virtualTreeConfig: virtualTreeRes.config,
      virtualTreeDecorations: virtualTreeRes.decorations,
      friendshipAwards: awardsRes.awards,
      unboxingLinks: isOwner ? unboxingRes.links : [],
      connection: {
        inviteCode: isOwner ? (ctx.connection?.invite_code ?? null) : null,
        ownerProfile: ctx.ownerProfile,
        partnerProfile: ctx.partnerProfile,
      },
      migration0007Pending:
        awardsRes.migrationMissing || unboxingRes.migrationMissing,
      migration0008Pending: virtualTreeRes.migrationMissing,
    });
  }

  // Otherwise check New Year owner space
  const space = await getOwnerSpace(
    session.supabase,
    session.user.id,
    spaceId
  );
  if (!space || space.edition !== "new-year") {
    return jsonError("Space not found.", 404);
  }

  const [quizRes, wrappedRes, boardRes, resolutionsRes, premiereVideoRes] = await Promise.all([
    session.supabase
      .from("bestie_quizzes")
      .select("id, space_id, owner_id, edition, title, questions, created_at, updated_at")
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id)
      .maybeSingle(),
    session.supabase
      .from("wrapped_contributions")
      .select(
        "id, space_id, owner_id, edition, contributor_alias, core_memory, one_word, song_or_vibe, is_hidden, created_at"
      )
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id)
      .order("created_at", { ascending: false })
      .limit(200),
    session.supabase
      .from("prediction_bingo_boards")
      .select("id, space_id, owner_id, edition, grid_size, tiles, created_at, updated_at")
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id)
      .maybeSingle(),
    session.supabase
      .from("resolutions")
      .select(
        "id, space_id, owner_id, edition, title, category, is_completed, is_private, sort_order, created_at, updated_at"
      )
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true })
      .limit(200),
    session.supabase
      .from("midnight_premiere_videos")
      .select("*")
      .eq("space_id", space.id)
      .eq("owner_id", session.user.id)
      .maybeSingle(),
  ]);

  const quiz = quizRes.data ?? null;
  const board = boardRes.data ?? null;
  const premiereVideo = premiereVideoRes.data ?? null;
  let premierePreviewUrl: string | null = null;
  if (premiereVideo?.storage_path) {
    try {
      const admin = createSupabaseAdminClient();
      const { data: signed } = await admin.storage
        .from(PREMIERE_VIDEO_BUCKET)
        .createSignedUrl(premiereVideo.storage_path, 120);
      premierePreviewUrl = signed?.signedUrl ?? null;
    } catch {
      premierePreviewUrl = null;
    }
  }

  const [attemptsRes, stampsRes] = await Promise.all([
    quiz
      ? session.supabase
          .from("bestie_attempts")
          .select(
            "id, quiz_id, owner_id, guest_name, answers, score, total_questions, is_hidden, created_at"
          )
          .eq("quiz_id", quiz.id)
          .eq("owner_id", session.user.id)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    board
      ? session.supabase
          .from("prediction_bingo_stamps")
          .select(
            "id, board_id, owner_id, guest_alias, selected_indices, custom_prediction, is_hidden, created_at"
          )
          .eq("board_id", board.id)
          .eq("owner_id", session.user.id)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  return jsonOk({
    edition: "new-year",
    bestieQuiz: quiz,
    bestieAttempts: attemptsRes.data ?? [],
    wrappedContributions: wrappedRes.data ?? [],
    bingoBoard: board,
    bingoStamps: stampsRes.data ?? [],
    resolutions: resolutionsRes.data ?? [],
    premiereVideo,
    premierePreviewUrl,
  });
}
