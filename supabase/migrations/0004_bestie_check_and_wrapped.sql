-- 0004_bestie_check_and_wrapped.sql
-- Phase 3, Stage 2: Bestie Check quizzes/attempts (strict answer privacy + server-side scoring) and My 2026 Wrapped.

CREATE OR REPLACE FUNCTION public.is_valid_bestie_questions(p_questions jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
STRICT
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
  SELECT
    jsonb_typeof(p_questions) = 'array'
    AND jsonb_array_length(p_questions) BETWEEN 1 AND 20
    AND pg_column_size(p_questions) <= 32768
    AND coalesce(
      (
        SELECT bool_and(
          jsonb_typeof(q) = 'object'
          AND jsonb_typeof(q -> 'prompt') = 'string'
          AND char_length(btrim(q ->> 'prompt')) BETWEEN 3 AND 200
          AND jsonb_typeof(q -> 'options') = 'array'
          AND jsonb_array_length(q -> 'options') = 4
          AND coalesce(
            (
              SELECT bool_and(
                jsonb_typeof(opt) = 'string'
                AND char_length(btrim(opt #>> '{}')) BETWEEN 1 AND 100
              )
              FROM jsonb_array_elements(q -> 'options') AS opt
            ),
            false
          )
          AND jsonb_typeof(q -> 'correctIndex') = 'number'
          AND (q ->> 'correctIndex') ~ '^[0-3]$'
        )
        FROM jsonb_array_elements(p_questions) AS q
      ),
      false
    );
$$;

REVOKE ALL ON FUNCTION public.is_valid_bestie_questions(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_valid_bestie_questions(jsonb) TO authenticated, service_role;

CREATE TABLE public.bestie_quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL UNIQUE,
  owner_id uuid NOT NULL,
  edition text NOT NULL DEFAULT 'new-year' CHECK (edition = 'new-year'),
  title text NOT NULL DEFAULT 'Bestie Check' CHECK (char_length(btrim(title)) BETWEEN 1 AND 80),
  questions jsonb NOT NULL CHECK (public.is_valid_bestie_questions(questions)),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bestie_quizzes_id_owner_unique UNIQUE (id, owner_id),
  CONSTRAINT bestie_quizzes_space_owner_edition_fk
    FOREIGN KEY (space_id, owner_id, edition)
    REFERENCES public.user_spaces(id, owner_id, edition)
    ON DELETE CASCADE
);

CREATE INDEX bestie_quizzes_owner_idx
  ON public.bestie_quizzes (owner_id);

ALTER TABLE public.bestie_quizzes ENABLE ROW LEVEL SECURITY;

-- Guests must NEVER have direct SELECT access (prevents exposing correctIndex)
REVOKE ALL ON public.bestie_quizzes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bestie_quizzes TO authenticated;
GRANT ALL ON public.bestie_quizzes TO service_role;

CREATE POLICY bestie_quizzes_select_own
  ON public.bestie_quizzes
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE POLICY bestie_quizzes_insert_own
  ON public.bestie_quizzes
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY bestie_quizzes_update_own
  ON public.bestie_quizzes
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY bestie_quizzes_delete_own
  ON public.bestie_quizzes
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE TRIGGER bestie_quizzes_protect_immutable
  BEFORE UPDATE ON public.bestie_quizzes
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_space_child_immutable_columns();

CREATE TRIGGER bestie_quizzes_set_updated_at
  BEFORE UPDATE ON public.bestie_quizzes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Guest quiz attempts: inserted strictly server-side with DB-verified score calculation
CREATE TABLE public.bestie_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  guest_name text NOT NULL CHECK (char_length(btrim(guest_name)) BETWEEN 1 AND 32),
  answers jsonb NOT NULL CHECK (jsonb_typeof(answers) = 'array' AND pg_column_size(answers) <= 4096),
  score smallint NOT NULL CHECK (score >= 0),
  total_questions smallint NOT NULL CHECK (total_questions BETWEEN 1 AND 20 AND score <= total_questions),
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bestie_attempts_id_owner_unique UNIQUE (id, owner_id),
  CONSTRAINT bestie_attempts_quiz_owner_fk
    FOREIGN KEY (quiz_id, owner_id)
    REFERENCES public.bestie_quizzes(id, owner_id)
    ON DELETE CASCADE
);

CREATE INDEX bestie_attempts_quiz_created_idx
  ON public.bestie_attempts (quiz_id, created_at DESC);

CREATE INDEX bestie_attempts_owner_created_idx
  ON public.bestie_attempts (owner_id, created_at DESC);

ALTER TABLE public.bestie_attempts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.bestie_attempts FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.bestie_attempts TO authenticated;
GRANT UPDATE (is_hidden) ON public.bestie_attempts TO authenticated;
GRANT ALL ON public.bestie_attempts TO service_role;

CREATE POLICY bestie_attempts_select_own
  ON public.bestie_attempts
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE POLICY bestie_attempts_update_own
  ON public.bestie_attempts
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY bestie_attempts_delete_own
  ON public.bestie_attempts
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

-- Enforce answer count matching quiz question count and compute score authoritatively
CREATE OR REPLACE FUNCTION public.validate_bestie_attempt()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_questions jsonb;
  v_total integer;
  v_score integer := 0;
  v_ans jsonb;
  v_expected integer;
  i integer;
BEGIN
  SELECT q.questions
  INTO v_questions
  FROM public.bestie_quizzes AS q
  WHERE q.id = NEW.quiz_id
    AND q.owner_id = NEW.owner_id;

  IF v_questions IS NULL THEN
    RAISE EXCEPTION 'Target quiz not found for quiz_id % and owner_id %', NEW.quiz_id, NEW.owner_id
      USING ERRCODE = '23503';
  END IF;

  v_total := jsonb_array_length(v_questions);

  IF jsonb_typeof(NEW.answers) IS DISTINCT FROM 'array'
     OR jsonb_array_length(NEW.answers) <> v_total THEN
    RAISE EXCEPTION 'Answer count (%) must equal quiz question count (%)',
      coalesce(jsonb_array_length(NEW.answers), 0), v_total
      USING ERRCODE = '22023';
  END IF;

  FOR i IN 0..(v_total - 1) LOOP
    v_ans := NEW.answers -> i;
    IF jsonb_typeof(v_ans) IS DISTINCT FROM 'number' OR (v_ans #>> '{}') !~ '^[0-3]$' THEN
      RAISE EXCEPTION 'Invalid answer at index %; expected integer 0..3', i
        USING ERRCODE = '22023';
    END IF;

    v_expected := ((v_questions -> i) ->> 'correctIndex')::integer;
    IF ((v_ans #>> '{}')::integer) = v_expected THEN
      v_score := v_score + 1;
    END IF;
  END LOOP;

  NEW.total_questions := v_total;
  NEW.score := v_score;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_bestie_attempt() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER bestie_attempts_validate_insert
  BEFORE INSERT ON public.bestie_attempts
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_bestie_attempt();

-- My 2026 Wrapped friend contributions
CREATE TABLE public.wrapped_contributions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  edition text NOT NULL DEFAULT 'new-year' CHECK (edition = 'new-year'),
  contributor_alias text NOT NULL CHECK (char_length(btrim(contributor_alias)) BETWEEN 1 AND 32),
  core_memory text NOT NULL CHECK (char_length(btrim(core_memory)) BETWEEN 2 AND 280),
  one_word text NOT NULL CHECK (char_length(btrim(one_word)) BETWEEN 1 AND 24),
  song_or_vibe text NOT NULL CHECK (char_length(btrim(song_or_vibe)) BETWEEN 1 AND 60),
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wrapped_contributions_id_owner_unique UNIQUE (id, owner_id),
  CONSTRAINT wrapped_contributions_space_owner_edition_fk
    FOREIGN KEY (space_id, owner_id, edition)
    REFERENCES public.user_spaces(id, owner_id, edition)
    ON DELETE CASCADE
);

CREATE INDEX wrapped_contributions_space_hidden_created_idx
  ON public.wrapped_contributions (space_id, is_hidden, created_at DESC);

CREATE INDEX wrapped_contributions_owner_created_idx
  ON public.wrapped_contributions (owner_id, created_at DESC);

ALTER TABLE public.wrapped_contributions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.wrapped_contributions FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.wrapped_contributions TO authenticated;
GRANT UPDATE (is_hidden) ON public.wrapped_contributions TO authenticated;
GRANT ALL ON public.wrapped_contributions TO service_role;

CREATE POLICY wrapped_contributions_select_own
  ON public.wrapped_contributions
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE POLICY wrapped_contributions_update_own
  ON public.wrapped_contributions
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY wrapped_contributions_delete_own
  ON public.wrapped_contributions
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);
