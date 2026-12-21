-- 0002_user_spaces_and_features.sql
-- Phase 3, Stage 2: Personal seasonal spaces and per-feature toggles with composite ownership keys.

CREATE TABLE public.user_spaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  edition text NOT NULL CHECK (edition IN ('christmas', 'new-year')),
  season_year smallint NOT NULL CHECK (season_year BETWEEN 2026 AND 2100),
  title text NULL CHECK (title IS NULL OR char_length(btrim(title)) BETWEEN 1 AND 60),
  share_code text NOT NULL UNIQUE CHECK (share_code ~ '^[A-Za-z0-9_-]{10,24}$'),
  passcode_hash text NULL,
  accepting_responses boolean NOT NULL DEFAULT true,
  unboxing_unlocked boolean NOT NULL DEFAULT false,
  unlock_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_spaces_owner_edition_year_unique UNIQUE (owner_id, edition, season_year),
  CONSTRAINT user_spaces_id_owner_unique UNIQUE (id, owner_id),
  CONSTRAINT user_spaces_id_owner_edition_unique UNIQUE (id, owner_id, edition)
);

CREATE INDEX user_spaces_owner_edition_idx
  ON public.user_spaces (owner_id, edition);

ALTER TABLE public.user_spaces ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.user_spaces FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_spaces TO authenticated;
GRANT ALL ON public.user_spaces TO service_role;

CREATE POLICY user_spaces_select_own
  ON public.user_spaces
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE POLICY user_spaces_insert_own
  ON public.user_spaces
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY user_spaces_update_own
  ON public.user_spaces
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY user_spaces_delete_own
  ON public.user_spaces
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE OR REPLACE FUNCTION public.protect_user_space_immutable_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Space id cannot be modified' USING ERRCODE = '42501';
  END IF;
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'Space owner_id cannot be reassigned' USING ERRCODE = '42501';
  END IF;
  IF NEW.edition IS DISTINCT FROM OLD.edition THEN
    RAISE EXCEPTION 'Space edition cannot be modified' USING ERRCODE = '42501';
  END IF;
  IF NEW.season_year IS DISTINCT FROM OLD.season_year THEN
    RAISE EXCEPTION 'Space season_year cannot be modified' USING ERRCODE = '42501';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Space created_at cannot be modified' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_user_space_immutable_columns() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.protect_user_space_immutable_columns() TO authenticated, service_role;

CREATE TRIGGER user_spaces_protect_immutable
  BEFORE UPDATE ON public.user_spaces
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_user_space_immutable_columns();

CREATE TRIGGER user_spaces_set_updated_at
  BEFORE UPDATE ON public.user_spaces
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Reusable immutability guard for child tables of user_spaces
CREATE OR REPLACE FUNCTION public.protect_space_child_immutable_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Record id cannot be modified' USING ERRCODE = '42501';
  END IF;
  IF NEW.space_id IS DISTINCT FROM OLD.space_id THEN
    RAISE EXCEPTION 'Record space_id cannot be reassigned' USING ERRCODE = '42501';
  END IF;
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'Record owner_id cannot be reassigned' USING ERRCODE = '42501';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Record created_at cannot be modified' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_space_child_immutable_columns() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.protect_space_child_immutable_columns() TO authenticated, service_role;

-- Per-feature toggles & prompts inside a user space
CREATE TABLE public.space_features (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  feature_key text NOT NULL CHECK (
    feature_key IN (
      'unsaid_chapter',
      'friendship_tree',
      'secret_santa',
      'friendship_awards',
      'christmas_unboxing',
      'bestie_check',
      'wrapped_2026',
      'prediction_bingo',
      'resolution_2027',
      'midnight_premiere'
    )
  ),
  edition text NOT NULL GENERATED ALWAYS AS (
    CASE
      WHEN feature_key IN (
        'unsaid_chapter',
        'friendship_tree',
        'secret_santa',
        'friendship_awards',
        'christmas_unboxing'
      ) THEN 'christmas'
      ELSE 'new-year'
    END
  ) STORED,
  is_enabled boolean NOT NULL DEFAULT true,
  custom_prompt text NULL CHECK (custom_prompt IS NULL OR char_length(custom_prompt) <= 160),
  config_json jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (
    jsonb_typeof(config_json) = 'object' AND pg_column_size(config_json) <= 8192
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT space_features_space_feature_unique UNIQUE (space_id, feature_key),
  CONSTRAINT space_features_space_owner_edition_fk
    FOREIGN KEY (space_id, owner_id, edition)
    REFERENCES public.user_spaces(id, owner_id, edition)
    ON DELETE CASCADE
);

CREATE INDEX space_features_owner_space_idx
  ON public.space_features (owner_id, space_id);

ALTER TABLE public.space_features ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.space_features FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.space_features TO authenticated;
GRANT ALL ON public.space_features TO service_role;

CREATE POLICY space_features_select_own
  ON public.space_features
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE POLICY space_features_insert_own
  ON public.space_features
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY space_features_update_own
  ON public.space_features
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY space_features_delete_own
  ON public.space_features
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE TRIGGER space_features_protect_immutable
  BEFORE UPDATE ON public.space_features
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_space_child_immutable_columns();

CREATE TRIGGER space_features_set_updated_at
  BEFORE UPDATE ON public.space_features
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();
