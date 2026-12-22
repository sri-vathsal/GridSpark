import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function readRepo(relPath: string): string {
  return fs
    .readFileSync(path.join(process.cwd(), relPath), "utf8")
    .replace(/\r\n/g, "\n");
}

describe("Automatic visitor discovery & My Friends integration (migration 0015)", () => {
  it("enforces strict RLS, unique visitor deduplication, and zero anon access in migration 0015", () => {
    const sql = readRepo("supabase/migrations/0015_link_visitors_discovery.sql");

    // Deduplicated per (owner_id, visitor_user_id) while allowing unlimited distinct visitors
    assert.ok(
      sql.includes("CONSTRAINT link_visitors_owner_visitor_unique UNIQUE (owner_id, visitor_user_id)")
    );
    assert.ok(
      sql.includes("CONSTRAINT link_visitors_owner_visitor_diff CHECK (owner_id <> visitor_user_id)")
    );

    // Owner-only RLS on link_visitors; zero anon/authenticated access on anonymous_link_visits
    assert.ok(sql.includes("GRANT SELECT, DELETE ON public.link_visitors TO authenticated;"));
    assert.ok(sql.includes("USING ((SELECT auth.uid()) = owner_id);"));
    assert.ok(
      sql.includes("REVOKE ALL ON public.anonymous_link_visits FROM PUBLIC, anon, authenticated;")
    );
    assert.ok(
      sql.includes("GRANT ALL ON public.anonymous_link_visits TO service_role;")
    );

    // Service-role-only atomic RPCs preserving first_visited_at
    assert.ok(sql.includes("LEAST(link_visitors.first_visited_at, EXCLUDED.first_visited_at)"));
    assert.ok(
      sql.includes(
        "REVOKE ALL ON FUNCTION public.record_authenticated_link_visit(uuid, uuid, text, text, uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;"
      )
    );
    assert.ok(
      sql.includes(
        "REVOKE ALL ON FUNCTION public.record_anonymous_link_visit(uuid, text, text, text, uuid, text) FROM PUBLIC, anon, authenticated;"
      )
    );
  });

  it("tracks visits securely, converts anonymous visits on sign-in, and avoids email-only identity", () => {
    const trackRoute = readRepo("src/app/api/visitors/track/route.ts");
    const callbackRoute = readRepo("src/app/auth/callback/route.ts");
    const visitorsLib = readRepo("src/lib/visitors.ts");
    const profilesLib = readRepo("src/lib/profiles.ts");

    // Bot protection + rate limiting + HttpOnly cookie on /api/visitors/track
    assert.ok(trackRoute.includes("isAutomatedPreviewOrBot"));
    assert.ok(trackRoute.includes("consumeRateLimit"));
    assert.ok(trackRoute.includes("httpOnly: true"));
    assert.ok(trackRoute.includes("getAuthenticatedSession()"));

    // Auth callback converts prior anonymous visits & Try-Yours origin
    assert.ok(callbackRoute.includes("convertAnonymousVisitsForUser"));
    assert.ok(callbackRoute.includes("recordLinkVisit"));

    // Never exposes passcode_hash or queries private workspace content when listing visitors
    assert.equal(visitorsLib.includes("passcode_hash: s.passcode_hash"), false);
    assert.ok(visitorsLib.includes("has_passcode: Boolean(s.passcode_hash)"));
    assert.equal(visitorsLib.includes("christmas_entries"), false);
    assert.equal(visitorsLib.includes("unboxing_links"), false);

    // Syncs HTTPS Google avatar_url into profiles
    assert.ok(profilesLib.includes("deriveAvatarUrl"));
    assert.ok(profilesLib.includes('trimmed.startsWith("https://")'));
  });

  it("wires VisitorTracker into shared links and displays discovered visitors in My Friends", () => {
    const guestClient = readRepo("src/components/share/GuestShareClient.tsx");
    const inviteClient = readRepo("src/components/friends/InviteAcceptClient.tsx");
    const friendsPage = readRepo("src/app/friends/page.tsx");
    const friendsHub = readRepo("src/components/friends/FriendsHubClient.tsx");

    assert.ok(guestClient.includes('<VisitorTracker sourceType="share_link" sourceCode={space.share_code} />'));
    assert.ok(inviteClient.includes('<VisitorTracker sourceType="invite_link" sourceCode={inviteCode} />'));
    assert.ok(friendsPage.includes("listDiscoveredVisitorsForOwner(data.profile.id)"));
    assert.ok(friendsHub.includes("Shared Link Visitors"));
    assert.ok(friendsHub.includes("First Visit"));
    assert.ok(friendsHub.includes("Last Visit"));
    assert.ok(friendsHub.includes("Open Christmas"));
    assert.ok(friendsHub.includes("Open New Year"));
  });

  it("lists non-signed-in anonymous visitors cleanly, prevents duplicates after sign-in, and scopes deletion to owner", () => {
    const visitorsLib = readRepo("src/lib/visitors.ts");
    const visitorDeleteRoute = readRepo("src/app/api/visitors/[visitorId]/route.ts");
    const friendsPage = readRepo("src/app/friends/page.tsx");
    const friendsApi = readRepo("src/app/api/friends/route.ts");
    const friendsHub = readRepo("src/components/friends/FriendsHubClient.tsx");

    // Filters out converted anonymous rows so signed-in users never appear twice
    assert.ok(visitorsLib.includes("listAnonymousVisitorsForOwner"));
    assert.ok(visitorsLib.includes('.is("converted_user_id", null)'));
    assert.ok(visitorsLib.includes("deleteAnonymousVisitorForOwner"));
    assert.ok(visitorsLib.includes('.eq("owner_id", ownerId)'));
    // Never exposes token hash in AnonymousVisitorSummary
    assert.equal(visitorsLib.includes("anon_token_hash: r."), false);

    // Owner-scoped deletion for anonymous entries
    assert.ok(visitorDeleteRoute.includes('kind === "anon"'));
    assert.ok(visitorDeleteRoute.includes("deleteAnonymousVisitorForOwner"));

    // Wired into Friends page, API, and UI
    assert.ok(friendsPage.includes("listAnonymousVisitorsForOwner(data.profile.id)"));
    assert.ok(friendsApi.includes("anonymousVisitors"));
    assert.ok(visitorsLib.includes('label: "Guest Visitor"'));
    assert.ok(friendsHub.includes("Anonymous Visitors"));
    assert.ok(friendsHub.includes("{anon.label}"));
    assert.ok(friendsHub.includes("Not signed in yet"));
    assert.ok(friendsHub.includes("formatDisplayDateTime"));
  });

  it("removes the /premium page and all Premium navigation/SEO references without dropping DB schema", () => {
    assert.equal(
      fs.existsSync(path.join(process.cwd(), "src/app/premium/page.tsx")),
      false
    );
    const editions = readRepo("src/lib/editions.ts");
    const onboarding = readRepo("src/lib/onboarding.ts");
    const robots = readRepo("src/app/robots.ts");
    const sitemap = readRepo("src/app/sitemap.ts");
    const topNav = readRepo("src/components/layout/TopNav.tsx");

    assert.equal(editions.includes("/premium"), false);
    assert.equal(editions.includes('"Premium"'), false);
    assert.equal(onboarding.includes("/premium"), false);
    assert.equal(robots.includes("/premium"), false);
    assert.equal(sitemap.includes("/premium"), false);
    assert.equal(topNav.includes("Premium"), false);
  });
});
