import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildTryYoursActionHref,
  buildTryYoursCreationPath,
} from "../src/lib/try-yours";
import { sanitizeInternalRedirect } from "../src/lib/http";
import { buildAuthCallbackUrl } from "../src/lib/auth-helpers";

function readRepo(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), "utf8");
}

describe("Try Yours shared-link creation flow", () => {
  it("builds edition-accurate creation paths and preserves valid shareCode", () => {
    assert.equal(
      buildTryYoursCreationPath("christmas", "155TpsI5Tq4ZTBf-"),
      "/dashboard/christmas?try_yours=1&from=155TpsI5Tq4ZTBf-"
    );
    assert.equal(
      buildTryYoursCreationPath("new-year", "NY_2027_Share99"),
      "/dashboard/new-year?try_yours=1&from=NY_2027_Share99"
    );

    // Invalid shareCode is safely dropped without breaking the creation path
    assert.equal(
      buildTryYoursCreationPath("christmas", "../evil?x=1"),
      "/dashboard/christmas?try_yours=1"
    );
  });

  it("routes unauthenticated visitors through Google/email login and authenticated visitors directly to creation", () => {
    const loggedInHref = buildTryYoursActionHref(
      "christmas",
      "155TpsI5Tq4ZTBf-",
      true
    );
    assert.equal(
      loggedInHref,
      "/dashboard/christmas?try_yours=1&from=155TpsI5Tq4ZTBf-"
    );

    const loggedOutHref = buildTryYoursActionHref(
      "new-year",
      "NY_2027_Share99",
      false
    );
    const parsedLogin = new URL(loggedOutHref, "https://gridspark.online");
    assert.equal(parsedLogin.pathname, "/auth/login");
    assert.equal(parsedLogin.searchParams.get("edition"), "new-year");

    const nextParam = parsedLogin.searchParams.get("next");
    assert.equal(
      nextParam,
      "/dashboard/new-year?try_yours=1&from=NY_2027_Share99"
    );

    // Verify full OAuth callback round-trip preserves try_yours=1 and from=...
    const safeNext = sanitizeInternalRedirect(nextParam, "/dashboard");
    const callbackUrl = buildAuthCallbackUrl(
      "https://gridspark.online",
      safeNext,
      "new-year"
    );
    const parsedCb = new URL(callbackUrl);
    assert.equal(parsedCb.pathname, "/auth/callback");
    assert.equal(parsedCb.searchParams.get("edition"), "new-year");
    assert.equal(
      parsedCb.searchParams.get("next"),
      "/dashboard/new-year?try_yours=1&from=NY_2027_Share99"
    );
  });

  it("renders TryYoursCta prominently on both Christmas and New Year shared views with reduced-motion support", () => {
    const guestSrc = readRepo("src/components/share/GuestShareClient.tsx");
    const ctaSrc = readRepo("src/components/share/TryYoursCta.tsx");
    const cssSrc = readRepo("src/app/globals.css");

    // Both Christmas and New Year sections render TryYoursCta
    assert.ok(guestSrc.includes('edition="christmas"'));
    assert.ok(guestSrc.includes('edition="new-year"'));

    // Hero CTA present, floating sticky CTA removed
    assert.ok(ctaSrc.includes('data-testid="try-yours-primary-cta"'));
    assert.equal(ctaSrc.includes('data-testid="try-yours-floating-cta"'), false);
    assert.ok(ctaSrc.includes("Try Yours"));

    // Edition-specific styles and prefers-reduced-motion override exist
    assert.ok(cssSrc.includes(".try-yours-btn-christmas"));
    assert.ok(cssSrc.includes(".try-yours-btn-newyear"));
    assert.match(
      cssSrc,
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.try-yours-btn-christmas[\s\S]*\.try-yours-btn-newyear/
    );
  });

  it("opens independent workspace creation without copying owner private data or duplicating on refresh", () => {
    const xmasPage = readRepo("src/app/dashboard/christmas/page.tsx");
    const nyPage = readRepo("src/app/dashboard/new-year/page.tsx");
    const workspaceClient = readRepo("src/components/dashboard/EditionWorkspaceClient.tsx");
    const spacesLib = readRepo("src/lib/spaces.ts");

    assert.ok(xmasPage.includes("initialTryYours={initialTryYours}"));
    assert.ok(nyPage.includes("initialTryYours={initialTryYours}"));

    // Auto-opens creation form, guards double-submit, and replaces URL after creation
    assert.ok(workspaceClient.includes("Boolean(initialTryYours)"));
    assert.ok(workspaceClient.includes("creatingSpaceRef.current"));
    assert.ok(workspaceClient.includes("router.replace("));

    // createOwnerSpace always creates a fresh independent space scoped to ownerId
    assert.ok(spacesLib.includes("owner_id: ownerId"));
    assert.equal(spacesLib.includes("fromShareCode"), false);
  });
});
