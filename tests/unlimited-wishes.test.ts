import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function readRepo(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), "utf8");
}

describe("Unlimited same-year wishes creation (migration 0014)", () => {
  it("drops only the personal duplicate-year uniqueness index and keeps safety constraints intact", () => {
    const sql = readRepo("supabase/migrations/0014_allow_multiple_spaces_per_year.sql");

    // Removes both legacy constraint (defensively) and 0009 personal unique index
    assert.match(
      sql,
      /DROP CONSTRAINT IF EXISTS user_spaces_owner_edition_year_unique;/i
    );
    assert.match(
      sql,
      /DROP INDEX IF EXISTS public\.user_spaces_personal_unique_idx;/i
    );

    // Replaces with a non-unique lookup index for fast owner/edition/year queries
    assert.match(
      sql,
      /CREATE INDEX IF NOT EXISTS user_spaces_owner_edition_year_idx\s+ON public\.user_spaces \(owner_id, edition, season_year\);/i
    );
    assert.equal(/CREATE UNIQUE INDEX/i.test(sql), false);

    // Strictly non-destructive: no DELETE/TRUNCATE/DROP TABLE/UPDATE
    assert.equal(/\b(DELETE\s+FROM|TRUNCATE|DROP\s+TABLE|UPDATE\s+public\.)\b/i.test(sql), false);

    // Preserves share_code uniqueness, composite FK targets, range check, and friendship idempotency
    assert.equal(/user_spaces_share_code_key/i.test(sql.replace(/--.*$/gm, "")), false);
    assert.equal(/user_spaces_id_owner_unique/i.test(sql.replace(/--.*$/gm, "")), false);
    assert.equal(/user_spaces_id_owner_edition_unique/i.test(sql.replace(/--.*$/gm, "")), false);
    assert.equal(/user_spaces_friendship_unique_idx/i.test(sql.replace(/--.*$/gm, "")), false);
    assert.equal(/user_spaces_season_year_check/i.test(sql.replace(/--.*$/gm, "")), false);
  });

  it("removes duplicate-year rejection logic from createOwnerSpace while preserving share_code retries", () => {
    const spacesSrc = readRepo("src/lib/spaces.ts");

    assert.equal(spacesSrc.includes("You already created a"), false);
    assert.equal(spacesSrc.includes("existingPersonal"), false);
    assert.equal(spacesSrc.includes("user_spaces_personal_unique_idx"), false);
    assert.equal(spacesSrc.includes("user_spaces_owner_edition_year_unique"), false);

    // Keeps unique share_code retry loop and authentication-bound admin creation
    assert.ok(spacesSrc.includes("const shareCode = generateShareCode();"));
    assert.ok(
      spacesSrc.includes('if (error?.code === "23505" && (error.message ?? "").includes("share_code"))')
    );
  });

  it("updates client-api fallback 409 copy and keeps wishes APIs free of annual limits", () => {
    const clientApiSrc = readRepo("src/lib/client-api.ts");
    assert.equal(
      clientApiSrc.includes("This workspace already exists for that edition and year."),
      false
    );

    const spacesRouteSrc = readRepo("src/app/api/spaces/route.ts");
    const unsaidRouteSrc = readRepo("src/app/api/spaces/[spaceId]/unsaid/route.ts");
    const giftsRouteSrc = readRepo("src/app/api/spaces/[spaceId]/gifts/route.ts");

    for (const src of [spacesRouteSrc, unsaidRouteSrc, giftsRouteSrc]) {
      assert.equal(/already created|already sent|once per year|per calendar year/i.test(src), false);
    }

    // Preserves authentication checks across all three routes
    assert.ok(spacesRouteSrc.includes("getAuthenticatedSession()"));
    assert.ok(unsaidRouteSrc.includes("getAuthenticatedSession()"));
    assert.ok(giftsRouteSrc.includes("getAuthenticatedSession()"));
  });

  it("preserves per-recipient independent opened state tracking (migration 0013)", () => {
    const m0013 = readRepo("supabase/migrations/0013_per_recipient_wishes_state.sql");
    assert.ok(m0013.includes("CREATE TABLE IF NOT EXISTS public.recipient_unsaid_states"));
    assert.ok(m0013.includes("CREATE TABLE IF NOT EXISTS public.recipient_gift_states"));
    assert.ok(m0013.includes("UNIQUE (entry_id, recipient_user_id)"));
    assert.ok(m0013.includes("UNIQUE (gift_id, recipient_user_id)"));
    assert.ok(m0013.includes("record_recipient_unsaid_open"));
    assert.ok(m0013.includes("record_recipient_gift_open"));
  });

  it("disambiguates multiple untitled spaces in the same edition and year in the workspace switcher", () => {
    const uiSrc = readRepo("src/components/dashboard/EditionWorkspaceClient.tsx");
    assert.ok(uiSrc.includes("getSpaceDisplayLabel"));
    assert.ok(uiSrc.includes("s.share_code.slice(-4)"));
    assert.ok(uiSrc.includes("setEditionSpaces((prev) => [created, ...prev]);"));
  });
});
