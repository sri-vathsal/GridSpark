-- 0014_allow_multiple_spaces_per_year.sql
-- Allow users to create unlimited personal seasonal wishes workspaces within the
-- same calendar year (e.g. multiple Christmas 2026 or New Year 2027 spaces)
-- without overwriting, replacing, or deleting any previous workspace or history.
--
-- Strictly additive/backward-compatible:
-- - Drops ONLY the personal duplicate-year unique index (user_spaces_personal_unique_idx)
--   and defensively drops legacy user_spaces_owner_edition_year_unique if present.
-- - Adds a non-unique lookup index on (owner_id, edition, season_year) to keep
--   owner/year queries fast.
-- - Preserves:
--     * all existing rows and history (ZERO deletes, ZERO overwrites)
--     * user_spaces_share_code_key (unique share links)
--     * user_spaces_id_owner_unique & user_spaces_id_owner_edition_unique (composite FKs)
--     * user_spaces_season_year_check (2026..2100 range check)
--     * user_spaces_friendship_unique_idx (idempotent invite acceptance per friendship)
--     * all RLS policies, immutability triggers, and 0013 per-recipient state tracking

ALTER TABLE public.user_spaces
  DROP CONSTRAINT IF EXISTS user_spaces_owner_edition_year_unique;

DROP INDEX IF EXISTS public.user_spaces_personal_unique_idx;

CREATE INDEX IF NOT EXISTS user_spaces_owner_edition_year_idx
  ON public.user_spaces (owner_id, edition, season_year);
