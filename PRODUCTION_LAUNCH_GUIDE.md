# Dear 2027 / GridSpark — Production Launch Guide

> Status: **Code-level hardening & local prep complete. Do not deploy until every P0 item is completed and verified.**
> Stable baseline checkpoint tag: `pre-launch-checkpoint` (`bceb3cf`).
> Test database (`dear-2027-test` / `ytuptnnqqwkbtymxzgmi`) is **not** your production database and must never be used as production.

---

## 1. Unsaid Chapter Permission Decision (Action Required Before Changing Code)

Current **enforced** behaviour in the live codebase:

| Action | Workspace Owner | Authenticated Friend (Partner) | Unauthenticated Shared-Link Visitor (`/p/[shareCode]`) |
| --- | --- | --- | --- |
| Read notes | Allowed (`GET /api/spaces/[spaceId]/unsaid`) | Allowed (`GET /api/spaces/[spaceId]/unsaid`) | Allowed (SSR props on `/p/[shareCode]`, hidden notes excluded) |
| Create / send note | Allowed (`POST /api/spaces/[spaceId]/unsaid` → `201`) | **Blocked (`403`)** | **Blocked (`403` on `POST /api/guest/[shareCode]/christmas`)** |
| Mark note opened | Allowed (`PATCH /api/christmas-entries/[entryId]`) | Allowed **only** `{ is_opened: true }` (cannot edit/hide/unopen) | Allowed (`POST /api/guest/[shareCode]/unsaid/[entryId]`, bots ignored) |
| Edit / hide / delete note | Allowed (`PATCH`/`DELETE /api/christmas-entries/[entryId]`) | **Blocked (`403`)** | **Blocked (`403` on `PATCH`/`DELETE`)** |
| UI composer & labels | Visible composer; sender/recipient labels hidden in shared view | Read-only cards; zero composer | Read-only cards; zero composer |

**Why it is currently owner-only:** Earlier instructions requested owner-only notes with friend read-only + open tracking (`403` on friend writes). A later QA checklist mentioned friend replies. **No permissions were changed silently.** Confirm one of:
- **Option A (Keep current):** Owner-to-friend notes only, friend opens & reads, `is_opened` tracked. Zero code changes needed.
- **Option B (Enable two-way replies):** Explicitly approve allowing an accepted friendship participant to compose replies inside `POST /api/spaces/[spaceId]/unsaid` (with a separate confirmation for whether unauthenticated `/p/[shareCode]` guests remain read-only or can also reply).

---

## 2. Production Supabase Setup (Separate New Project)

Create a **brand-new Supabase project** (e.g., `dear-2027-prod`) in the region closest to your hosting provider and users. Do **not** run migrations on `dear-2027-test` again.

### A. Apply Migrations in Exact Numeric Order (`supabase/migrations/`)

Run **one file per query** in the **production** SQL Editor. Stop immediately if any statement returns an error:

1. `0001_helpers_and_profiles.sql` — Extensions, `set_updated_at()`, `profiles`, column protection, `handle_new_user()`, `on_auth_user_created` trigger.
2. `0002_user_spaces_and_features.sql` — `user_spaces`, `space_features`, composite `(id, owner_id, edition)` keys, immutability triggers. *(Depends on `0001`.)*
3. `0003_christmas_entries.sql` — `christmas_entries` (`edition = 'christmas'`). *(Depends on `0002`.)*
4. `0004_bestie_check_and_wrapped.sql` — `bestie_quizzes`, `bestie_attempts`, server-side scoring trigger, `wrapped_contributions`. *(Depends on `0002`.)*
5. `0005_bingo_and_resolutions.sql` — `prediction_bingo_boards`, `prediction_bingo_stamps`, `resolutions`. *(Depends on `0002`.)*
6. `0006_notifications_moderation_ratelimits.sql` — `notifications`, `moderation_reports`, `submission_rate_limits`, `check_and_increment_rate_limit()`, `cleanup_expired_rate_limits()`. *(Depends on `0001–0005`.)*
7. `0007_shared_tree_awards_and_unboxing.sql` — `friendship_connections`, `friendship_tree_items`, `friendship_awards`, `unboxing_links`, `unboxing_replies`, `is_christmas_space_participant()`. *(Depends on `0002`.)*
8. `0008_virtual_tree_and_premiere_videos.sql` — `user_spaces.premiere_timezone`, `virtual_tree_configs`, `virtual_tree_decorations`, `midnight_premiere_videos`. *(Depends on `0002`, `0007`.)*
9. `0009_friendships_and_personal_invites.sql` — `personal_invite_codes`, `friendships`, `user_spaces.friendship_id`, `is_space_participant()`, updated participant RLS. *(Depends on `0001`, `0002`, `0007`, `0008`.)*
10. `0010_wish_studio.sql` — `wishes` table (kept for schema continuity; UI retired). *(Depends on `0001`.)*
11. `0011_received_wishes.sql` — `received_wishes` table (kept for schema continuity; guest write route retired). *(Depends on `0001`, `0002`.)*
12. `0012_unboxing_gifts_in_workspace.sql` — Additive columns on `unboxing_links` + participant `SELECT` policies on `unboxing_links`/`unboxing_replies`. *(Depends on `0007`, `0009`.)*

> Note: None of `0001`–`0012` contain `DROP TABLE`, `DROP DATABASE`, or `DROP SCHEMA`.

### B. Pre-Create Private Storage Buckets

Storage buckets are not declared in SQL migrations (the app has an idempotent server-side fallback using `SUPABASE_SERVICE_ROLE_KEY`). Pre-create both **private** buckets in **Supabase Dashboard → Storage**:

| Bucket Name | Public | Max File Size | Allowed MIME Types |
| --- | --- | --- | --- |
| `midnight-premiere-videos` | **`false` (Private)** | `52428800` (50 MB) | `video/mp4` |
| `midnight-premiere-photos` | **`false` (Private)** | `5242880` (5 MB) | `image/jpeg`, `image/png`, `image/webp` |

Keep **zero** public/anon Storage policies on both buckets. All uploads and playback use server-verified signed URLs.

### C. Post-Migration Read-Only Checks

Run the verification SQL queries in `supabase/TEST_DEPLOYMENT_GUIDE.md` (Section 4) against the production project to confirm:
- Every table in `public` has `rls_enabled = true`.
- Zero `anon` or `PUBLIC` table grants or policies exist.
- `submission_rate_limits` has 0 `authenticated` policies and `check_and_increment_rate_limit` is `service_role`-only.

---

## 3. Production Environment Variables

See `.env.production.example` for the exact placeholder template:

| Variable | Exposure | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | **Public** | `https://<your-production-domain>` (no trailing slash). Drives `metadataBase`, `robots.txt`, `sitemap.xml`, and auto-enables HSTS. |
| `NEXT_PUBLIC_SUPABASE_URL` | **Public** | Production Supabase Project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Public** | Production Supabase anon/publishable key (RLS-protected). |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-Only** | Bypasses RLS for verified server handlers, rate limiting, and signed storage URLs. Never prefix with `NEXT_PUBLIC_`. |
| `GUEST_RATE_LIMIT_SALT` | **Server-Only** | Fresh 64-char lowercase hex string (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). Never reuse the test salt. |

---

## 4. Google OAuth & Supabase Auth Configuration

The existing PKCE flow (`src/app/auth/login/page.tsx` → `/auth/callback` → `exchangeCodeForSession`) safely preserves `next`, `edition`, `space`, and `feature` parameters and rejects open redirects via `sanitizeInternalRedirect()`.

1. **Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client ID:**
   - **Authorized JavaScript origins:**
     - `https://<your-production-domain>`
   - **Authorized redirect URIs:**
     - `https://<prod-supabase-project-ref>.supabase.co/auth/v1/callback`
   - Move the **OAuth consent screen** from *Testing* to *In Production* (so arbitrary friends can sign in, not just test users).
2. **Production Supabase Dashboard → Authentication → Providers → Google:**
   - Enable **Google** and enter your production Client ID & Client Secret (never store the secret in `.env` or Git).
3. **Production Supabase Dashboard → Authentication → URL Configuration:**
   - **Site URL:** `https://<your-production-domain>`
   - **Additional Redirect URLs:**
     - `https://<your-production-domain>/auth/callback`
     - `https://<your-production-domain>/auth/callback**`
     - *(Keep `http://localhost:3000/auth/callback` only in `dear-2027-test`, not in production unless explicitly needed.)*

---

## 5. Hosting & Domain Comparison (Free / Low-Cost)

| Option | Cost Tier | Next.js 15 App Router Fit | Region Control | Notes |
| --- | --- | --- | --- | --- |
| **Vercel (Hobby / Pro)** | Free (Hobby, non-commercial) / \$20 mo (Pro) | Native zero-config (SSR, `next/image` AVIF/WebP, Edge Middleware, automatic HTTPS/HSTS via `VERCEL=1`) | Yes (Pro/configurable function region; colocate with Supabase region) | Easiest setup. Check Hobby terms if monetizing `/premium`. |
| **Railway / Render / Fly.io** | Free/low-cost usage tiers (\$5+ mo typical) | Good via standard `npm run build` / `npm run start` (Node 22 LTS) | Yes (pick region matching Supabase) | Better if running commercial tiers early or needing predictable container runtime. |
| **Cloudflare (OpenNext)** | Free tier generous | Requires `@opennextjs/cloudflare` adapter | Global edge | Extra build adapter maintenance; not recommended for first launch. |

**Build & Runtime Requirements:**
- Node.js **22 LTS** (or 20 LTS; locally verified on Node 24).
- Install: `npm ci`
- Build: `npm run build`
- Start (self-hosted): `npm run start`
- Image optimization: `images.formats: ["image/avif", "webp"]` enabled in `next.config.ts`.
- HTTPS required: `Strict-Transport-Security` header automatically activates when `NEXT_PUBLIC_APP_URL` starts with `https://` or `VERCEL=1`.
- Recommended: Deploy app compute in the **same region** as your production Supabase database to minimize `/p/[shareCode]` SSR latency.

---

## 6. Private GitHub Repository & CI Setup (Manual After Your Approval)

Local Git is already initialized on `main` (`bceb3cf`, zero secrets). No remote is configured.

1. Create a **Private** repository on GitHub (do **not** initialize with README/gitignore).
2. Connect and push (only when you approve):
   ```powershell
   Set-Location "C:\Projects\Dear 2027"
   git remote add origin https://github.com/<your-username>/<your-private-repo>.git
   git status
   git push -u origin main
   ```
3. CI workflow is ready at `.github/workflows/ci.yml`. On every push/PR to `main`, GitHub Actions (free tier for public repos / generous free minutes on private) runs:
   - `npm ci`
   - `npx eslint . --max-warnings=0`
   - `npx tsc --noEmit`
   - `npx tsx --test "tests/security-and-validation.test.ts"`
   - `npm run build` (using safe CI-only placeholder env vars)

---

## 7. Free Uptime Monitoring & Error Logging

- **Health endpoint:** `GET https://<your-production-domain>/api/health` → `200`, `Cache-Control: no-store`, body `{"status":"ok","service":"gridspark","timestamp":"..."}` (zero secrets or user/DB data).
- **Uptime alerts (free):** Configure **UptimeRobot** or **Better Stack** (free tier) to poll `/api/health` every 5 minutes and email you on non-200 or timeout > 10s.
- **Error tracking (optional free tier):**
  - Start with your host's built-in serverless/runtime logs (Vercel Runtime Logs or Render/Fly logs).
  - Optionally add `@sentry/nextjs` free developer plan later for stack traces (ensure PII scrubbing / `sendDefaultPii: false`). Do not configure without explicit account approval.

---

## 8. Two-Account Manual Browser QA Script (Run Before Public Launch)

Use **two separate Google accounts** in **two separate browser profiles** (Profile A = Owner, Profile B = Friend). Do **not** skip any step.

| # | Area | Action | Expected Result | Status |
| --- | --- | --- | --- | --- |
| 1 | Auth | Sign in as Account A with Google | Lands on intended page, session persists across refresh | PENDING |
| 2 | Auth | Open `/dashboard/new-year?space=<id>&feature=bestie_check` signed out, then log in | Returns to exact `?space=` & `?feature=` URL | PENDING |
| 3 | Auth | Sign out Account A | Protected routes show sign-in guard; `/api/spaces` returns `401` | PENDING |
| 4 | Profile | Create Christmas + New Year workspace, switch, refresh, logout/login | Both appear in My Workspaces and persist | PENDING |
| 5 | Profile | Delete one temporary test workspace | Confirm dialog shows correct name; only that space is removed; other stays intact | PENDING |
| 6 | Auth / Friends | Account A copies personal invite link; Account B opens & accepts | Account B appears in A's My Friends (and vice versa); cannot self-invite | PENDING |
| 7 | Christmas — Tree | Account A picks theme & adds ornament; Account B opens shared link | Identical theme & ornament visible to B; persists after refresh | PENDING |
| 8 | Christmas — Awards | Account A gives award; Account B gives award back | Certificates render properly for both; persists after refresh | PENDING |
| 9 | Christmas — Unboxing | Account A creates gift (scheduled & unlocked); B opens & replies | Locked gift stays locked until time; unlocked opens & reply shows to A | PENDING |
| 10 | Christmas — Unsaid | Account A writes note; Account B opens note | B reads note, `is_opened` updates for A; B sees no composer (per Option A) | PENDING |
| 11 | New Year — Bestie | Account A edits quiz (no Publish button) | Auto-saves; survives refresh; B's attempt saves without overwriting quiz | PENDING |
| 12 | New Year — Bingo | Account A edits board (no Save button) | Auto-saves; survives refresh; B's stamps save separately | PENDING |
| 13 | New Year — Resolutions | A adds public + private resolution | Public shows on shared link; private stays hidden from B | PENDING |
| 14 | New Year — Premiere Studio | A uploads 2+ JPG/PNG/WebP photos, reorders, deletes one | Validates format/5 MB; order persists after refresh | PENDING |
| 15 | New Year — Premiere Preview | A opens Preview Our Story, plays music, enters fullscreen | Exits cleanly via **✕**, **Escape**, and **Browser Back**; unsaved state preserved; reopens cleanly | PENDING |
| 16 | New Year — Premiere Playback | Scheduled vs manual unlock; B opens shared link & reacts | Pre-unlock stays gated; post-unlock plays video/photos via signed URL; reaction persists | PENDING |
| 17 | Isolation | Account B tries opening Account A's unrelated private workspace URL/API | Blocked (`401`/`403`/`404`) with zero data leak | PENDING |

---

## 9. Deferred Major Dependency Upgrade Plan (Separate Branch)

Do **not** upgrade inside `main` until after launch or in an isolated tested branch (`chore/next16-zod4`):

- **Current stable versions:** `next@15.5.31`, `eslint-config-next@15.5.31`, `react@19.3.1`, `react-dom@19.3.1`, `zod@3.25.76`, `tailwindcss@4.3.5`, `@tailwindcss/postcss@4.3.5`, `eslint@9.39.5`, `typescript@5.9.3`, `postcss@8.5.35` (top-level).
- **Current advisories (`npm audit --omit=dev`):** `0` critical, `2` high, `1` moderate:
  - `postcss <= 8.5.22` (transitive inside `next@15.5.31`) — build-time CSS only; low exposure. Fixed by `next@16.5.3`.
  - `zod < 4.6.6` (`GHSA-mrhx-c7xc-m3w5`) — memory exhaustion on oversized constrained collections. Partially mitigated by `256 KB` payload cap in `src/lib/http.ts`. Fixed by `zod@4.6.7`.
- **Upgrade checklist (on `chore/next16-zod4`):**
  1. Upgrade `next@16.5.3` + `eslint-config-next@16.5.3`; verify `middleware.ts`, async `params`/`searchParams`, `next/image`, dynamic imports, and `react@19.3.1` / `@tailwindcss/postcss@4.3.5` / `eslint@9.39.5`.
  2. Upgrade `zod@4.6.7`; audit `.strict()`, `.pipe()`, `.transform()`, `.refine()`, and `error.issues` across `src/lib/safety/moderation.ts`, `src/lib/http.ts`, `src/lib/premiere-experience.ts`, and `src/lib/received-wishes.ts`.
  3. Run `npx eslint . --max-warnings=0`, `npx tsc --noEmit`, `npx tsx --test`, `npm run build`, and full two-account manual QA before merging.
