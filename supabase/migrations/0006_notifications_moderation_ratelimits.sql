-- 0006_notifications_moderation_ratelimits.sql
-- Phase 3, Stage 2: Notifications, owner + guest moderation reports, and atomic server-only rate limiting.

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  edition text NOT NULL CHECK (edition IN ('christmas', 'new-year')),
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
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 100),
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 180),
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notifications_edition_feature_check CHECK (
    (edition = 'christmas' AND feature_key IN (
      'unsaid_chapter',
      'friendship_tree',
      'secret_santa',
      'friendship_awards',
      'christmas_unboxing'
    ))
    OR
    (edition = 'new-year' AND feature_key IN (
      'bestie_check',
      'wrapped_2026',
      'prediction_bingo',
      'resolution_2027',
      'midnight_premiere'
    ))
  )
);

CREATE INDEX notifications_user_read_created_idx
  ON public.notifications (user_id, is_read, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Only server handlers (service_role) insert notifications; owners read, mark read, or delete
REVOKE ALL ON public.notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.notifications TO authenticated;
GRANT UPDATE (is_read) ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

CREATE POLICY notifications_select_own
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY notifications_update_own
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY notifications_delete_own
  ON public.notifications
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- Moderation reports supporting both owner reports (private submissions) and guest reports (public share containers via service_role)
CREATE TABLE public.moderation_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_type text NOT NULL DEFAULT 'owner' CHECK (reporter_type IN ('owner', 'guest')),
  reporter_owner_id uuid NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  space_id uuid NULL REFERENCES public.user_spaces(id) ON DELETE CASCADE,
  target_table text NOT NULL CHECK (
    target_table IN (
      'christmas_entries',
      'bestie_attempts',
      'wrapped_contributions',
      'prediction_bingo_stamps',
      'user_spaces',
      'bestie_quizzes',
      'prediction_bingo_boards'
    )
  ),
  target_id uuid NOT NULL,
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 3 AND 200),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT moderation_reports_reporter_shape_check CHECK (
    (reporter_type = 'owner' AND reporter_owner_id IS NOT NULL AND space_id IS NULL)
    OR (reporter_type = 'guest' AND reporter_owner_id IS NULL AND space_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX moderation_reports_owner_unique_idx
  ON public.moderation_reports (reporter_owner_id, target_table, target_id)
  WHERE reporter_owner_id IS NOT NULL;

CREATE INDEX moderation_reports_reporter_created_idx
  ON public.moderation_reports (reporter_owner_id, created_at DESC);

ALTER TABLE public.moderation_reports ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.moderation_reports FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.moderation_reports TO authenticated;
GRANT INSERT (reporter_type, reporter_owner_id, target_table, target_id, reason)
  ON public.moderation_reports TO authenticated;
GRANT ALL ON public.moderation_reports TO service_role;

CREATE POLICY moderation_reports_select_own
  ON public.moderation_reports
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = reporter_owner_id);

CREATE POLICY moderation_reports_insert_own
  ON public.moderation_reports
  FOR INSERT
  TO authenticated
  WITH CHECK (
    reporter_type = 'owner'
    AND (SELECT auth.uid()) = reporter_owner_id
    AND space_id IS NULL
    AND status = 'open'
  );

-- Verify target ownership for owner reports and valid space linkage for guest reports
CREATE OR REPLACE FUNCTION public.validate_moderation_report_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_valid boolean := false;
BEGIN
  IF NEW.reporter_type = 'owner' THEN
    IF NEW.space_id IS NOT NULL THEN
      RAISE EXCEPTION 'Owner reports must not specify space_id' USING ERRCODE = '22023';
    END IF;
    IF NEW.target_table = 'christmas_entries' THEN
      SELECT EXISTS (
        SELECT 1 FROM public.christmas_entries e
        WHERE e.id = NEW.target_id AND e.owner_id = NEW.reporter_owner_id
      ) INTO v_valid;
    ELSIF NEW.target_table = 'bestie_attempts' THEN
      SELECT EXISTS (
        SELECT 1 FROM public.bestie_attempts a
        WHERE a.id = NEW.target_id AND a.owner_id = NEW.reporter_owner_id
      ) INTO v_valid;
    ELSIF NEW.target_table = 'wrapped_contributions' THEN
      SELECT EXISTS (
        SELECT 1 FROM public.wrapped_contributions w
        WHERE w.id = NEW.target_id AND w.owner_id = NEW.reporter_owner_id
      ) INTO v_valid;
    ELSIF NEW.target_table = 'prediction_bingo_stamps' THEN
      SELECT EXISTS (
        SELECT 1 FROM public.prediction_bingo_stamps s
        WHERE s.id = NEW.target_id AND s.owner_id = NEW.reporter_owner_id
      ) INTO v_valid;
    ELSE
      RAISE EXCEPTION 'Owners may only report submission records' USING ERRCODE = '42501';
    END IF;

    IF NOT v_valid THEN
      RAISE EXCEPTION 'Report target does not belong to reporting owner' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.reporter_type = 'guest' THEN
    IF NEW.target_table = 'user_spaces' THEN
      SELECT EXISTS (
        SELECT 1 FROM public.user_spaces sp
        WHERE sp.id = NEW.target_id AND sp.id = NEW.space_id
      ) INTO v_valid;
    ELSIF NEW.target_table = 'bestie_quizzes' THEN
      SELECT EXISTS (
        SELECT 1 FROM public.bestie_quizzes q
        WHERE q.id = NEW.target_id AND q.space_id = NEW.space_id
      ) INTO v_valid;
    ELSIF NEW.target_table = 'prediction_bingo_boards' THEN
      SELECT EXISTS (
        SELECT 1 FROM public.prediction_bingo_boards b
        WHERE b.id = NEW.target_id AND b.space_id = NEW.space_id
      ) INTO v_valid;
    ELSE
      RAISE EXCEPTION 'Guests may only report public space or board targets' USING ERRCODE = '42501';
    END IF;

    IF NOT v_valid THEN
      RAISE EXCEPTION 'Guest report target does not match space_id' USING ERRCODE = '23503';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_moderation_report_owner() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER moderation_reports_validate_insert
  BEFORE INSERT ON public.moderation_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_moderation_report_owner();

-- Server-only hashed rate limiting (never stores raw IP addresses)
CREATE TABLE public.submission_rate_limits (
  key_hash text PRIMARY KEY CHECK (key_hash ~ '^[a-f0-9]{64}$'),
  window_start timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 1 CHECK (request_count >= 1)
);

CREATE INDEX submission_rate_limits_window_idx
  ON public.submission_rate_limits (window_start);

ALTER TABLE public.submission_rate_limits ENABLE ROW LEVEL SECURITY;

-- Zero client policies: completely inaccessible to anon and authenticated roles
REVOKE ALL ON public.submission_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.submission_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.check_and_increment_rate_limit(
  p_key_hash text,
  p_window_seconds integer DEFAULT 60,
  p_max_requests integer DEFAULT 10
)
RETURNS TABLE (
  allowed boolean,
  current_count integer,
  retry_after_seconds integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_now timestamptz := now();
  v_window_start timestamptz;
  v_count integer;
BEGIN
  IF p_key_hash IS NULL OR p_key_hash !~ '^[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'Invalid rate-limit key hash' USING ERRCODE = '22023';
  END IF;

  IF p_window_seconds IS NULL OR p_window_seconds < 1 OR p_window_seconds > 86400 THEN
    RAISE EXCEPTION 'Invalid rate-limit window_seconds' USING ERRCODE = '22023';
  END IF;

  IF p_max_requests IS NULL OR p_max_requests < 1 OR p_max_requests > 1000 THEN
    RAISE EXCEPTION 'Invalid rate-limit max_requests' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.submission_rate_limits (key_hash, window_start, request_count)
  VALUES (p_key_hash, v_now, 1)
  ON CONFLICT (key_hash) DO UPDATE
  SET
    window_start = CASE
      WHEN submission_rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now
        THEN v_now
      ELSE submission_rate_limits.window_start
    END,
    request_count = CASE
      WHEN submission_rate_limits.window_start + make_interval(secs => p_window_seconds) <= v_now
        THEN 1
      ELSE LEAST(submission_rate_limits.request_count + 1, p_max_requests + 1)
    END
  RETURNING
    submission_rate_limits.window_start,
    submission_rate_limits.request_count
  INTO v_window_start, v_count;

  allowed := (v_count <= p_max_requests);
  current_count := v_count;
  retry_after_seconds := CASE
    WHEN allowed THEN 0
    ELSE GREATEST(
      1,
      CEIL(
        EXTRACT(EPOCH FROM (v_window_start + make_interval(secs => p_window_seconds) - v_now))
      )::integer
    )
  END;

  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.check_and_increment_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_increment_rate_limit(text, integer, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.cleanup_expired_rate_limits(
  p_older_than_seconds integer DEFAULT 3600
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_deleted integer := 0;
BEGIN
  IF p_older_than_seconds IS NULL OR p_older_than_seconds < 60 OR p_older_than_seconds > 604800 THEN
    RAISE EXCEPTION 'Invalid cleanup age threshold' USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.submission_rate_limits
  WHERE window_start + make_interval(secs => p_older_than_seconds) <= now();

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_expired_rate_limits(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_rate_limits(integer) TO service_role;
