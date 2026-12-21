# DEAR 2027 — Supabase Test Project (`dear-2027-test`) Migration Validation Guide

> [!CAUTION]
> **Target Project Isolation:** Execute these steps **ONLY** against the disposable Supabase test project **`dear-2027-test`**.  
> **NEVER** run these migrations against the main/production **Dear 2027** Supabase project until every migration and post-migration verification query below passes cleanly on `dear-2027-test`.

---

## 1. Execution Order (`supabase/migrations/`)

Run the six files **one at a time, in exact numerical order**:

1. `supabase/migrations/0001_helpers_and_profiles.sql`
2. `supabase/migrations/0002_user_spaces_and_features.sql`
3. `supabase/migrations/0003_christmas_entries.sql`
4. `supabase/migrations/0004_bestie_check_and_wrapped.sql`
5. `supabase/migrations/0005_bingo_and_resolutions.sql`
6. `supabase/migrations/0006_notifications_moderation_ratelimits.sql`

---

## 2. Opening the Supabase SQL Editor

1. Sign in to the Supabase Dashboard.
2. In the top project switcher, confirm the active project is **`dear-2027-test`** (check the project name and project reference ID in the breadcrumb/URL before doing anything else).
3. In the left navigation menu, click **SQL Editor**.
4. Click **+ New query** to open a clean query tab.

---

## 3. Step-by-Step Execution Procedure

> [!WARNING]
> **STOP IMMEDIATELY ON ANY ERROR:**  
> Execute **one migration file per query run**. If PostgreSQL returns any syntax error, permission error, constraint error, or notice of failure, **stop immediately**. Do **not** run the remaining migration files, and do **not** edit SQL files ad-hoc inside the editor to bypass an error—copy the exact PostgreSQL error message and investigate before continuing.

For each step `1` through `6`:

1. Open the next file in `supabase/migrations/` locally (`0001` first, ending at `0006`).
2. Copy the **entire file contents** into a blank **SQL Editor** tab in **`dear-2027-test`**.
3. Verify the tab contains **only** that single migration file and that the project header still shows **`dear-2027-test`**.
4. Click **Run** (or press `Ctrl + Enter` / `Cmd + Enter`).
5. Confirm `Success. No rows returned` (or clean completion with zero errors) before moving to the next migration file.
6. Clear the editor (or open a fresh **+ New query** tab) and proceed to the next file in sequence:
   - Step 1: `0001_helpers_and_profiles.sql` → Extensions (`pgcrypto`), `set_updated_at()`, `profiles` (no `authenticated` `DELETE`), `protect_profile_columns()`, `handle_new_user()`, `on_auth_user_created`
   - Step 2: `0002_user_spaces_and_features.sql` → `user_spaces`, `space_features`, immutability triggers, composite `(id, owner_id, edition)` keys
   - Step 3: `0003_christmas_entries.sql` → `christmas_entries` (`edition = 'christmas'`)
   - Step 4: `0004_bestie_check_and_wrapped.sql` → `is_valid_bestie_questions()`, `bestie_quizzes`, `bestie_attempts`, `validate_bestie_attempt()`, `wrapped_contributions`
   - Step 5: `0005_bingo_and_resolutions.sql` → `is_valid_bingo_tiles()`, `is_valid_bingo_indices()`, `prediction_bingo_boards`, `prediction_bingo_stamps`, `resolutions`
   - Step 6: `0006_notifications_moderation_ratelimits.sql` → `notifications`, `moderation_reports`, `validate_moderation_report_owner()`, `submission_rate_limits`, `check_and_increment_rate_limit()`, `cleanup_expired_rate_limits()`

---

## 4. Post-Migration Verification Queries

After all six migrations succeed, open a new read-only query tab in **`dear-2027-test`** and run the verification queries below to confirm every table, RLS flag, policy, grant, constraint, trigger, and function matches the security specification.

### A. Verify All 13 Tables & RLS Enabled

```sql
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
ORDER BY c.relname;
```

**Expected:** Exactly **13 tables** (`bestie_attempts`, `bestie_quizzes`, `christmas_entries`, `moderation_reports`, `notifications`, `prediction_bingo_boards`, `prediction_bingo_stamps`, `profiles`, `resolutions`, `space_features`, `submission_rate_limits`, `user_spaces`, `wrapped_contributions`), all with `rls_enabled = true`.

---

### B. Verify RLS Policies (Zero `anon` Policies, No `profiles_delete_own`)

```sql
SELECT
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, cmd, policyname;
```

**Expected:**
- Every policy targets `{authenticated}` (zero policies for `anon` or `public`).
- `profiles` has `SELECT` (`profiles_select_own`), `INSERT` (`profiles_insert_own` checking `is_premium = false`), and `UPDATE` (`profiles_update_own`), and **no `DELETE` policy**.
- `moderation_reports` has `SELECT` (`moderation_reports_select_own`) and `INSERT` (`moderation_reports_insert_own` checking `reporter_type = 'owner'`, `space_id IS NULL`, `status = 'open'`).
- `submission_rate_limits` returns **0 policies**.

---

### C. Verify Table-Level Grants (Zero `anon` Grants, No `profiles` `DELETE`)

```sql
SELECT
  table_name,
  grantee,
  string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('anon', 'authenticated', 'PUBLIC')
GROUP BY table_name, grantee
ORDER BY table_name, grantee;
```

**Expected:**
- `anon` and `PUBLIC` appear in **0 rows**.
- `profiles` (`authenticated`) shows **`SELECT` only** at the table level (no `DELETE`).
- `moderation_reports` (`authenticated`) shows **`SELECT` only** at the table level (no `UPDATE`/`DELETE`).
- `submission_rate_limits` (`authenticated`) shows **0 rows**.

---

### D. Verify Column-Level Grants (`profiles` & `moderation_reports`)

```sql
SELECT
  table_name,
  grantee,
  privilege_type,
  string_agg(column_name, ', ' ORDER BY column_name) AS granted_columns
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND grantee = 'authenticated'
  AND table_name IN (
    'profiles',
    'christmas_entries',
    'bestie_attempts',
    'wrapped_contributions',
    'prediction_bingo_stamps',
    'notifications',
    'moderation_reports'
  )
GROUP BY table_name, grantee, privilege_type
ORDER BY table_name, privilege_type;
```

**Expected:**
- `profiles` `INSERT`: `avatar_url, display_name, id, preferred_edition, student_tag, username` (`is_premium`, `created_at`, `updated_at` excluded).
- `profiles` `UPDATE`: `avatar_url, display_name, preferred_edition, student_tag, username` (`id`, `is_premium`, `created_at`, `updated_at` excluded).
- `moderation_reports` `INSERT`: `reason, reporter_owner_id, reporter_type, target_id, target_table` (`space_id` and `status` excluded).
- `christmas_entries` `UPDATE`: `is_hidden, is_opened, owner_guess`.
- `bestie_attempts`, `wrapped_contributions`, `prediction_bingo_stamps` `UPDATE`: `is_hidden`.
- `notifications` `UPDATE`: `is_read`.

---

### E. Verify Composite Ownership & Cross-Edition Constraints

```sql
SELECT
  conrelid::regclass AS table_name,
  conname AS constraint_name,
  contype AS constraint_type,
  pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE connamespace = 'public'::regnamespace
  AND conname IN (
    'user_spaces_id_owner_unique',
    'user_spaces_id_owner_edition_unique',
    'space_features_space_owner_edition_fk',
    'christmas_entries_space_owner_edition_fk',
    'bestie_quizzes_space_owner_edition_fk',
    'bestie_attempts_quiz_owner_fk',
    'wrapped_contributions_space_owner_edition_fk',
    'prediction_bingo_boards_space_owner_edition_fk',
    'prediction_bingo_stamps_board_owner_fk',
    'resolutions_space_owner_edition_fk',
    'notifications_edition_feature_check',
    'moderation_reports_reporter_shape_check'
  )
ORDER BY table_name::text, conname;
```

**Expected:** All 12 listed constraints present with `ON DELETE CASCADE` on foreign keys, `space_id IS NULL` on owner `moderation_reports`, and `edition` binding across feature tables.

---

### F. Verify All 15 Triggers (`public` + `auth.users`)

```sql
SELECT
  n.nspname AS table_schema,
  c.relname AS table_name,
  t.tgname AS trigger_name,
  p.proname AS function_name,
  t.tgenabled AS enabled_state
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_proc p ON p.oid = t.tgfoid
WHERE NOT t.tgisinternal
  AND n.nspname IN ('public', 'auth')
  AND p.pronamespace = 'public'::regnamespace
ORDER BY n.nspname, c.relname, t.tgname;
```

**Expected:** 15 triggers across `auth.users` (`on_auth_user_created`) and `public` tables (`profiles`, `user_spaces`, `space_features`, `bestie_quizzes`, `bestie_attempts`, `prediction_bingo_boards`, `resolutions`, `moderation_reports`), all referencing `public.*` trigger functions.

---

### G. Verify All 12 Functions, Security Modes, `search_path`, and `EXECUTE` Privileges

```sql
SELECT
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS args,
  CASE WHEN p.prosecdef THEN 'SECURITY DEFINER' ELSE 'SECURITY INVOKER' END AS security_mode,
  p.proconfig AS function_config,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
  has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_exec
FROM pg_proc p
WHERE p.pronamespace = 'public'::regnamespace
ORDER BY p.proname;
```

**Expected:**
- All **12** functions appear with `search_path=pg_catalog` or `search_path=pg_catalog, public` in `function_config`.
- `anon_exec = false` for **every** function.
- Trigger functions `handle_new_user`, `validate_bestie_attempt`, and `validate_moderation_report_owner` are `SECURITY DEFINER` with `auth_exec = false`.
- Rate-limit RPCs `check_and_increment_rate_limit` and `cleanup_expired_rate_limits` are `SECURITY DEFINER` with `anon_exec = false`, `auth_exec = false`, `service_exec = true`.
- `protect_profile_columns` is `SECURITY INVOKER`.
