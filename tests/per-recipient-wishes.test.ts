import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function readRepo(relPath: string): string {
  return fs
    .readFileSync(path.join(process.cwd(), relPath), "utf8")
    .replace(/\r\n/g, "\n");
}

describe("Migration 0013 per-recipient wishes state isolation", () => {
  it("creates recipient_unsaid_states and recipient_gift_states with strict self-or-owner RLS and zero destructive SQL", () => {
    const sql = readRepo("supabase/migrations/0013_per_recipient_wishes_state.sql");
    assert.ok(!/\bDROP\s+(TABLE|DATABASE|SCHEMA)\b/i.test(sql));
    assert.ok(sql.includes("UNIQUE (entry_id, recipient_user_id)"));
    assert.ok(sql.includes("UNIQUE (gift_id, recipient_user_id)"));
    assert.ok(sql.includes("ALTER TABLE public.recipient_unsaid_states ENABLE ROW LEVEL SECURITY;"));
    assert.ok(sql.includes("ALTER TABLE public.recipient_gift_states ENABLE ROW LEVEL SECURITY;"));
    assert.ok(sql.includes("REVOKE ALL ON public.recipient_unsaid_states FROM PUBLIC, anon, authenticated;"));
    assert.ok(sql.includes("REVOKE ALL ON public.recipient_gift_states FROM PUBLIC, anon, authenticated;"));
    assert.ok(sql.includes("REVOKE ALL ON FUNCTION public.record_recipient_unsaid_open(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;"));
    assert.ok(sql.includes("REVOKE ALL ON FUNCTION public.record_recipient_gift_open(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;"));
    assert.ok(sql.includes("REVOKE ALL ON FUNCTION public.record_recipient_gift_replied(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;"));
    assert.ok(sql.includes("ON CONFLICT (entry_id, recipient_user_id) DO UPDATE"));
    assert.ok(sql.includes("ON CONFLICT (gift_id, recipient_user_id) DO UPDATE"));
  });

  it("never reads or writes global is_opened/status flags for shared-link recipients", () => {
    const features = readRepo("src/lib/christmas-features.ts");
    assert.ok(features.includes("getRecipientUnsaidStatesMap(spaceId, viewerUserId)"));
    assert.ok(features.includes("getRecipientGiftStatesMap(spaceId, viewerUserId)"));
    assert.ok(features.includes(".eq(\"recipient_user_id\", viewerUserId)"));
    assert.ok(!features.includes("message: entry.is_opened ? entry.message : null"));
    assert.ok(!features.includes(".from(\"unboxing_links\")\n    .update("));

    const unsaidGuest = readRepo("src/app/api/guest/[shareCode]/unsaid/[entryId]/route.ts");
    assert.ok(unsaidGuest.includes("recordRecipientUnsaidOpen"));
    assert.ok(!unsaidGuest.includes(".update({ is_opened: true })"));

    const giftGuest = readRepo("src/app/api/guest/[shareCode]/gifts/[giftId]/route.ts");
    assert.ok(giftGuest.includes("recordRecipientGiftOpen"));
    assert.ok(giftGuest.includes("recordRecipientGiftReplied"));
    assert.ok(!giftGuest.includes('.from("unboxing_links")\n        .update('));

    const pageSrc = readRepo("src/app/p/[shareCode]/page.tsx");
    assert.ok(pageSrc.includes("viewerUserId"));
    assert.ok(pageSrc.includes("getPublicChristmasExperience(\n          snapshot.space.id,\n          snapshot.space.owner_id,\n          viewerUserId"));

    const legacyReply = readRepo("src/app/api/guest/[shareCode]/unboxing-reply/route.ts");
    assert.ok(legacyReply.includes("recordRecipientGiftReplied"));
    assert.ok(!legacyReply.includes('.from("unboxing_links")\n      .update('));
  });
});
