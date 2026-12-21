# DEAR 2027 — Database & Permissions Plan

**Database:** Supabase PostgreSQL  
**Authentication:** Supabase Auth (`auth.users`)  
**Security Model:** Row Level Security (RLS) enabled on **all 13 tables**; zero `anon` policies; private responses by default; composite `(id, owner_id)` foreign keys enforcing ownership integrity.  
**Verification Status:** Schema catalog audit (`13` tables, `44` policies, `14` FKs, `15` triggers, `12` functions) and **54/54** live HTTP + database integration tests passed on disposable test project **`dear-2027-test`** (`ytuptnnqqwkbtymxzgmi`). `getPublicSpaceSnapshot()` never selects `passcode_hash` or Bestie Check `questions` in RSC streams; sanitized quiz questions (`correctIndex` omitted) are served strictly through `POST /api/guest/[shareCode]/quiz`.

---

## 1. Architectural Principles

1. **One Account Across Both Editions:** `profiles.id` references `auth.users.id` (`ON DELETE CASCADE`). A student signs up once and owns spaces across `'christmas'` and `'new-year'` editions (matching `SeasonalEdition` in `src/types/domain.ts`).
2. **Private by Default:** `anon` has zero table access. Only `owner_id` (`auth.uid()`) can `SELECT` private submissions (`christmas_entries`, `bestie_attempts`, `wrapped_contributions`, `prediction_bingo_stamps`, `resolutions`).
3. **Server-Mediated Guest Writes:** Unauthenticated guests participate on `/p/[shareCode]` strictly via Next.js server handlers (`service_role`), which verify `share_code`, `accepting_responses`, feature `is_enabled`, optional salted `passcode_hash`, rate limits, Zod schemas, and moderation checks—never exposing `passcode_hash` or Bestie Check `correctIndex`.
4. **Composite Ownership & Cross-Edition Integrity:** `user_spaces`, `bestie_quizzes`, and `prediction_bingo_boards` expose `UNIQUE (id, owner_id)`. Child tables reference `(parent_id, owner_id)` via composite foreign keys so no child row can be attached to another user's parent space/quiz/board. In addition, `user_spaces` exposes `UNIQUE (id, owner_id, edition)`: `space_features` derives `edition` via a `GENERATED ALWAYS` column from `feature_key` and references `user_spaces(id, owner_id, edition)`, while edition-specific tables (`christmas_entries`, `bestie_quizzes`, `wrapped_contributions`, `prediction_bingo_boards`, `resolutions`) enforce pinned `edition` constants via `CHECK` constraints and composite `(space_id, owner_id, edition)` foreign keys.
5. **No Paid AI & Minimal Storage:** Pure PostgreSQL + JSONB with strict `pg_column_size` bounds. Supabase Storage is not provisioned.

---

## 2. Migration Structure (`supabase/migrations/`)

1. **`0001_helpers_and_profiles.sql`**
   - `pgcrypto` extension (`extensions` schema), `set_updated_at()` (`SECURITY INVOKER`).
   - `profiles`: `id` PK/FK, `username` (`^[a-z0-9_]{3,24}$`), `display_name`, `avatar_url`, `student_tag`, `preferred_edition` (`'christmas' | 'new-year'`), `is_premium` (`false` default).
   - Column-level `INSERT`/`UPDATE` grants omitting `is_premium`, `id` (on `UPDATE`), and `created_at`.
   - `protect_profile_columns()` (`SECURITY INVOKER`) blocking `id`, `created_at`, and non-`service_role` `is_premium` edits (no `postgres`/`supabase_admin` bypass).
   - `handle_new_user()` (`AFTER INSERT ON auth.users`, `SECURITY DEFINER SET search_path = pg_catalog, public`) with collision-safe retry loop generating valid `^[a-z0-9_]{3,24}$` usernames.

2. **`0002_user_spaces_and_features.sql`**
   - `user_spaces`: `(owner_id, edition, season_year)` unique (`season_year BETWEEN 2026 AND 2100`), `(id, owner_id)` unique, `(id, owner_id, edition)` unique, `share_code` (`^[A-Za-z0-9_-]{10,24}$`), `passcode_hash`, `accepting_responses`, `unboxing_unlocked`, `unlock_at`.
   - `protect_user_space_immutable_columns()` & reusable `protect_space_child_immutable_columns()`.
   - `space_features`: `(space_id, owner_id)` and `(space_id, owner_id, edition)` composite FKs to `user_spaces`, `edition` `GENERATED ALWAYS` from `feature_key` (enforcing strict cross-edition boundaries), `(space_id, feature_key)` unique across all 10 `FeatureKey` values in `src/lib/editions.ts`.

3. **`0003_christmas_entries.sql`**
   - `christmas_entries`: `edition = 'christmas'` (`CHECK`), `(space_id, owner_id)` and `(space_id, owner_id, edition)` composite FKs, `(id, owner_id)` unique, `feature_key IN ('unsaid_chapter','friendship_tree','secret_santa','friendship_awards')`, optional `sender_user_id` (`ON DELETE SET NULL`), `owner_guess`, `is_opened`, `is_hidden`.
   - Column-restricted `UPDATE (is_opened, is_hidden, owner_guess)` for owners; `INSERT` restricted to `service_role`.

4. **`0004_bestie_check_and_wrapped.sql`**
   - `is_valid_bestie_questions(jsonb)` (`IMMUTABLE STRICT SECURITY INVOKER SET search_path = pg_catalog`) validating `1..20` items, 4 string options, and `correctIndex` matching `^[0-3]$`.
   - `bestie_quizzes`: `edition = 'new-year'` (`CHECK`), `space_id` unique, `(space_id, owner_id)` and `(space_id, owner_id, edition)` composite FKs, `(id, owner_id)` unique.
   - `bestie_attempts`: `(quiz_id, owner_id)` composite FK, `(id, owner_id)` unique, `validate_bestie_attempt()` (`BEFORE INSERT`, `SECURITY DEFINER SET search_path = pg_catalog, public`) verifying answer count = quiz question count and computing `score` authoritatively in PostgreSQL.
   - `wrapped_contributions`: `edition = 'new-year'` (`CHECK`), `(space_id, owner_id)` and `(space_id, owner_id, edition)` composite FKs, `(id, owner_id)` unique, `UPDATE (is_hidden)` only.

5. **`0005_bingo_and_resolutions.sql`**
   - `is_valid_bingo_tiles(jsonb)` (16 unique tile objects `0..15`) and `is_valid_bingo_indices(smallint[])` (1D array, `1..16` selections, `0..15`, zero duplicates).
   - `prediction_bingo_boards`: `edition = 'new-year'` (`CHECK`), `space_id` unique, `grid_size = 4`, `(space_id, owner_id)` and `(space_id, owner_id, edition)` composite FKs, `(id, owner_id)` unique.
   - `prediction_bingo_stamps`: `(board_id, owner_id)` composite FK, `(id, owner_id)` unique, `CHECK (is_valid_bingo_indices(selected_indices))`, `UPDATE (is_hidden)` only.
   - `resolutions`: `edition = 'new-year'` (`CHECK`), `(space_id, owner_id)` and `(space_id, owner_id, edition)` composite FKs, owner-only `SELECT`/`INSERT`/`UPDATE`/`DELETE`.

6. **`0006_notifications_moderation_ratelimits.sql`**
   - `notifications`: `notifications_edition_feature_check` binding each `edition` strictly to its own `feature_key` set (or `NULL`); owner `SELECT`, `UPDATE (is_read)`, `DELETE`; server-only `INSERT`.
   - `moderation_reports`: supports `reporter_type IN ('owner', 'guest')`; tightened `moderation_reports_reporter_shape_check` (`owner` requires `reporter_owner_id IS NOT NULL AND space_id IS NULL`; `guest` requires `reporter_owner_id IS NULL AND space_id IS NOT NULL`); `space_id` removed from authenticated `GRANT INSERT`; `moderation_reports_insert_own` enforces `space_id IS NULL AND status = 'open'`; partial unique owner report index; `validate_moderation_report_owner()` (`BEFORE INSERT`, `SECURITY DEFINER SET search_path = pg_catalog, public`) verifying owner reports target the owner's own submissions (rejecting `space_id IS NOT NULL`) and guest reports reference valid public containers (`user_spaces`, `bestie_quizzes`, `prediction_bingo_boards`) via `service_role`.
   - `submission_rate_limits`: SHA-256 `key_hash` PK (no raw IPs), RLS enabled with **zero** client policies, `REVOKE ALL FROM PUBLIC, anon, authenticated`.
   - `check_and_increment_rate_limit(p_key_hash, p_window_seconds, p_max_requests)` & `cleanup_expired_rate_limits(p_older_than_seconds)`: atomic `ON CONFLICT DO UPDATE` rate limiter (`SECURITY DEFINER SET search_path = pg_catalog, public`) granted strictly to `service_role`.

---

## 3. Row Level Security (RLS) Permission Matrix

> `anon` has **no** grants and **no** policies on any table. All `authenticated` access uses `(SELECT auth.uid()) = owner_id / id / user_id`.

| Table | `SELECT` | `INSERT` | `UPDATE` | `DELETE` |
| :--- | :--- | :--- | :--- | :--- |
| `profiles` | Owner (`id`) | Owner (`is_premium = false`) + trigger | Owner (col-scoped; `is_premium` locked) | **Denied** (deleted only via `auth.users` cascade) |
| `user_spaces` | Owner (`owner_id`) | Owner | Owner (immutable `id/owner_id/edition/season_year`) | Owner |
| `space_features` | Owner (`owner_id`) | Owner (composite FK) | Owner | Owner |
| `christmas_entries` | Owner (`owner_id`) | **Service-role only** | Owner (`is_opened, is_hidden, owner_guess` only) | Owner |
| `bestie_quizzes` | Owner (`owner_id`) | Owner (composite FK) | Owner | Owner |
| `bestie_attempts` | Owner (`owner_id`) | **Service-role only** | Owner (`is_hidden` only) | Owner |
| `wrapped_contributions` | Owner (`owner_id`) | **Service-role only** | Owner (`is_hidden` only) | Owner |
| `prediction_bingo_boards` | Owner (`owner_id`) | Owner (composite FK) | Owner | Owner |
| `prediction_bingo_stamps` | Owner (`owner_id`) | **Service-role only** | Owner (`is_hidden` only) | Owner |
| `resolutions` | Owner (`owner_id`) | Owner (composite FK) | Owner | Owner |
| `notifications` | Owner (`user_id`) | **Service-role only** | Owner (`is_read` only) | Owner |
| `moderation_reports` | Owner (`reporter_owner_id`) | Owner (`reporter_type='owner', reporter_owner_id=auth.uid(), space_id IS NULL, status='open'`; `space_id` not granted) / Guest via **service-role** (`space_id IS NOT NULL`) | **Denied** | **Denied** |
| `submission_rate_limits` | **Denied** | **Service-role RPC only** | **Service-role RPC only** | **Service-role RPC only** |
