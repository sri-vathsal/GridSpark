-- 0005_bingo_and_resolutions.sql
-- Phase 3, Stage 2: 2027 Prediction Bingo boards/stamps (with strict 0..15 unique array checks) and 2027 Resolutions.

CREATE OR REPLACE FUNCTION public.is_valid_bingo_tiles(p_tiles jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
STRICT
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
  SELECT
    jsonb_typeof(p_tiles) = 'array'
    AND jsonb_array_length(p_tiles) = 16
    AND pg_column_size(p_tiles) <= 16384
    AND coalesce(
      (
        SELECT bool_and(
          jsonb_typeof(t) = 'object'
          AND jsonb_typeof(t -> 'index') = 'number'
          AND (t ->> 'index') ~ '^([0-9]|1[0-5])$'
          AND jsonb_typeof(t -> 'label') = 'string'
          AND char_length(btrim(t ->> 'label')) BETWEEN 1 AND 80
          AND jsonb_typeof(t -> 'is_completed_by_owner') = 'boolean'
        )
        FROM jsonb_array_elements(p_tiles) AS t
      ),
      false
    )
    AND (
      SELECT count(DISTINCT (t ->> 'index')::integer)
      FROM jsonb_array_elements(p_tiles) AS t
    ) = 16;
$$;

REVOKE ALL ON FUNCTION public.is_valid_bingo_tiles(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_valid_bingo_tiles(jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_valid_bingo_indices(p_indices smallint[])
RETURNS boolean
LANGUAGE sql
IMMUTABLE
STRICT
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
  SELECT
    array_ndims(p_indices) = 1
    AND cardinality(p_indices) BETWEEN 1 AND 16
    AND NOT EXISTS (
      SELECT 1
      FROM unnest(p_indices) AS x
      WHERE x IS NULL OR x < 0 OR x > 15
    )
    AND (
      SELECT count(DISTINCT x)
      FROM unnest(p_indices) AS x
    ) = cardinality(p_indices);
$$;

REVOKE ALL ON FUNCTION public.is_valid_bingo_indices(smallint[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_valid_bingo_indices(smallint[]) TO authenticated, service_role;

CREATE TABLE public.prediction_bingo_boards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL UNIQUE,
  owner_id uuid NOT NULL,
  edition text NOT NULL DEFAULT 'new-year' CHECK (edition = 'new-year'),
  grid_size smallint NOT NULL DEFAULT 4 CHECK (grid_size = 4),
  tiles jsonb NOT NULL CHECK (public.is_valid_bingo_tiles(tiles)),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT prediction_bingo_boards_id_owner_unique UNIQUE (id, owner_id),
  CONSTRAINT prediction_bingo_boards_space_owner_edition_fk
    FOREIGN KEY (space_id, owner_id, edition)
    REFERENCES public.user_spaces(id, owner_id, edition)
    ON DELETE CASCADE
);

CREATE INDEX prediction_bingo_boards_owner_idx
  ON public.prediction_bingo_boards (owner_id);

ALTER TABLE public.prediction_bingo_boards ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.prediction_bingo_boards FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prediction_bingo_boards TO authenticated;
GRANT ALL ON public.prediction_bingo_boards TO service_role;

CREATE POLICY prediction_bingo_boards_select_own
  ON public.prediction_bingo_boards
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE POLICY prediction_bingo_boards_insert_own
  ON public.prediction_bingo_boards
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY prediction_bingo_boards_update_own
  ON public.prediction_bingo_boards
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY prediction_bingo_boards_delete_own
  ON public.prediction_bingo_boards
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE TRIGGER prediction_bingo_boards_protect_immutable
  BEFORE UPDATE ON public.prediction_bingo_boards
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_space_child_immutable_columns();

CREATE TRIGGER prediction_bingo_boards_set_updated_at
  BEFORE UPDATE ON public.prediction_bingo_boards
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Guest bingo stamps (0..15 unique indices, max 16 selections)
CREATE TABLE public.prediction_bingo_stamps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  guest_alias text NOT NULL CHECK (char_length(btrim(guest_alias)) BETWEEN 1 AND 32),
  selected_indices smallint[] NOT NULL CHECK (public.is_valid_bingo_indices(selected_indices)),
  custom_prediction text NULL CHECK (custom_prediction IS NULL OR char_length(custom_prediction) <= 120),
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT prediction_bingo_stamps_id_owner_unique UNIQUE (id, owner_id),
  CONSTRAINT prediction_bingo_stamps_board_owner_fk
    FOREIGN KEY (board_id, owner_id)
    REFERENCES public.prediction_bingo_boards(id, owner_id)
    ON DELETE CASCADE
);

CREATE INDEX prediction_bingo_stamps_board_created_idx
  ON public.prediction_bingo_stamps (board_id, created_at DESC);

CREATE INDEX prediction_bingo_stamps_owner_created_idx
  ON public.prediction_bingo_stamps (owner_id, created_at DESC);

ALTER TABLE public.prediction_bingo_stamps ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.prediction_bingo_stamps FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.prediction_bingo_stamps TO authenticated;
GRANT UPDATE (is_hidden) ON public.prediction_bingo_stamps TO authenticated;
GRANT ALL ON public.prediction_bingo_stamps TO service_role;

CREATE POLICY prediction_bingo_stamps_select_own
  ON public.prediction_bingo_stamps
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE POLICY prediction_bingo_stamps_update_own
  ON public.prediction_bingo_stamps
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY prediction_bingo_stamps_delete_own
  ON public.prediction_bingo_stamps
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

-- 2027 personal resolutions (strictly owner-only)
CREATE TABLE public.resolutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  edition text NOT NULL DEFAULT 'new-year' CHECK (edition = 'new-year'),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  category text NOT NULL DEFAULT 'personal' CHECK (
    category IN ('academics', 'health', 'career', 'friendships', 'creative', 'personal')
  ),
  is_completed boolean NOT NULL DEFAULT false,
  is_private boolean NOT NULL DEFAULT true,
  sort_order smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT resolutions_space_owner_edition_fk
    FOREIGN KEY (space_id, owner_id, edition)
    REFERENCES public.user_spaces(id, owner_id, edition)
    ON DELETE CASCADE
);

CREATE INDEX resolutions_space_sort_idx
  ON public.resolutions (space_id, sort_order ASC, created_at ASC);

CREATE INDEX resolutions_owner_idx
  ON public.resolutions (owner_id);

ALTER TABLE public.resolutions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.resolutions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.resolutions TO authenticated;
GRANT ALL ON public.resolutions TO service_role;

CREATE POLICY resolutions_select_own
  ON public.resolutions
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE POLICY resolutions_insert_own
  ON public.resolutions
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY resolutions_update_own
  ON public.resolutions
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY resolutions_delete_own
  ON public.resolutions
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE TRIGGER resolutions_protect_immutable
  BEFORE UPDATE ON public.resolutions
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_space_child_immutable_columns();

CREATE TRIGGER resolutions_set_updated_at
  BEFORE UPDATE ON public.resolutions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();
