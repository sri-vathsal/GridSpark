import { cookies } from "next/headers";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { validateGuestRequest } from "@/lib/guest-guard";
import { jsonError, jsonOk, parseJsonBody } from "@/lib/http";
import {
  containsBlockedContent,
  sanitizeUserText,
  virtualTreeConfigUpdateSchema,
  virtualTreeDecorationCreateSchema,
} from "@/lib/safety/moderation";
import { listVirtualTreeState } from "@/lib/christmas-features";
import { notifySpaceOwner } from "@/lib/spaces";

const GUEST_DEC_COOKIE = "gs_guest_decs";

const guestDecorationCreateSchema = virtualTreeDecorationCreateSchema.extend({
  author_name: z
    .string()
    .transform((v) => sanitizeUserText(v))
    .refine((v) => v.length >= 1 && v.length <= 40, {
      message: "Your name must be between 1 and 40 characters.",
    })
    .refine((v) => !containsBlockedContent(v), {
      message: "Your name contains unsafe language.",
    })
    .optional(),
});

async function getCurrentUserId(): Promise<string | null> {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return null;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user?.id ?? null;
  } catch {
    return null;
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  try {
    const { shareCode } = await context.params;
    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: "guest:tree:read",
      windowSeconds: 60,
      maxRequests: 60,
      expectedEdition: "christmas",
      requirePasscode: false,
      requireAcceptingResponses: false,
    });
    if (!guard.ok) return guard.response;

    const tree = await listVirtualTreeState(guard.space.id);
    return jsonOk({
      config: tree.config,
      decorations: tree.decorations.map((d) => ({
        ...d,
        author_user_id: d.author_user_id === guard.space.owner_id ? "owner" : null,
      })),
    });
  } catch {
    return jsonError("Unable to load Virtual Christmas Tree right now.", 503);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  try {
    const { shareCode } = await context.params;
    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: "guest:tree:config",
      windowSeconds: 60,
      maxRequests: 30,
      expectedEdition: "christmas",
      requirePasscode: false,
      requireAcceptingResponses: false,
    });
    if (!guard.ok) return guard.response;

    const parsed = await parseJsonBody(request, virtualTreeConfigUpdateSchema);
    if (!parsed.ok) return parsed.response;

    const { version, ...configPatch } = parsed.data;
    if (Object.keys(configPatch).length === 0) {
      return jsonError("No tree settings provided.", 400);
    }

    await listVirtualTreeState(guard.space.id);
    const admin = createSupabaseAdminClient();
    const { data: config, error } = await admin
      .from("virtual_tree_configs")
      .update(configPatch)
      .eq("space_id", guard.space.id)
      .eq("version", version)
      .select("*")
      .maybeSingle();

    if (error) {
      return jsonError("Unable to update tree customization right now.", 400);
    }

    if (!config) {
      const { data: current } = await admin
        .from("virtual_tree_configs")
        .select("*")
        .eq("space_id", guard.space.id)
        .maybeSingle();
      if (current) {
        return jsonError(
          "Your friend just updated the tree settings. Synced latest state to avoid overwriting.",
          409
        );
      }
      return jsonError("Unable to update tree customization right now.", 400);
    }

    return jsonOk({ config });
  } catch {
    return jsonError("Unable to update Virtual Christmas Tree right now.", 503);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ shareCode: string }> }
) {
  try {
    const { shareCode } = await context.params;
    const guard = await validateGuestRequest({
      request,
      shareCode,
      scope: "guest:tree:add",
      windowSeconds: 60,
      maxRequests: 25,
      expectedEdition: "christmas",
      requirePasscode: false,
      requireAcceptingResponses: false,
    });
    if (!guard.ok) return guard.response;

    const parsed = await parseJsonBody(request, guestDecorationCreateSchema);
    if (!parsed.ok) return parsed.response;

    await listVirtualTreeState(guard.space.id);
    const userId = await getCurrentUserId();
    const authorName = parsed.data.author_name || "Friend";
    const initials =
      parsed.data.author_initials ||
      authorName
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? "")
        .join("") ||
      "FR";

    const admin = createSupabaseAdminClient();
    const { data: decoration, error } = await admin
      .from("virtual_tree_decorations")
      .insert({
        space_id: guard.space.id,
        author_user_id: userId,
        author_name: authorName,
        author_initials: initials,
        decoration_type: parsed.data.decoration_type ?? "ornament",
        shape: parsed.data.shape ?? "bauble",
        color: parsed.data.color ?? "crimson",
        message: parsed.data.message,
        photo_url: parsed.data.photo_url ?? null,
        pos_x: Number((parsed.data.pos_x ?? 50).toFixed(2)),
        pos_y: Number((parsed.data.pos_y ?? 52).toFixed(2)),
      })
      .select("*")
      .maybeSingle();

    if (error || !decoration) {
      return jsonError("Unable to add decoration to the tree.", 400);
    }

    await notifySpaceOwner({
      userId: guard.space.owner_id,
      edition: "christmas",
      featureKey: "friendship_tree",
      title: `${authorName} decorated your Christmas Tree!`,
      body: `Added a new ${decoration.decoration_type.replace("_", " ")} to your shared tree.`,
    });

    // Track guest-created decoration ID in HttpOnly cookie so the friend can edit/delete ONLY their own
    const jar = await cookies();
    const existingIds = (jar.get(GUEST_DEC_COOKIE)?.value ?? "")
      .split(",")
      .filter(Boolean)
      .slice(-40);
    const nextIds = [...existingIds, decoration.id].join(",");
    jar.set(GUEST_DEC_COOKIE, nextIds, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return jsonOk(
      {
        decoration: {
          ...decoration,
          author_user_id:
            decoration.author_user_id === guard.space.owner_id ? "owner" : null,
        },
        editableByGuest: true,
      },
      201
    );
  } catch {
    return jsonError("Unable to add decoration right now.", 503);
  }
}
