-- 0015_link_visitors_discovery.sql
-- Additive, non-destructive automatic visitor discovery & friend listing:
-- 1. public.link_visitors: deduplicated (owner_id, visitor_user_id) records of
--    authenticated users who opened a shared workspace or personal invite link.
-- 2. public.anonymous_link_visits: strictly server-only hashed-token visits recorded
--    prior to Google/email authentication, converted automatically upon sign-in.
-- 3. Atomic SECURITY DEFINER RPCs (service_role only) preserving first_visited_at
--    and preventing duplicate rows across unlimited visitors on the same link.

CREATE TABLE IF NOT EXISTS public.link_visitors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  visitor_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source_type text NOT NULL CHECK (source_type IN ('share_link', 'invite_link')),
  source_code text NOT NULL CHECK (source_code ~ '^[A-Za-z0-9_-]{10,24}$'),
  source_space_id uuid NULL REFERENCES public.user_spaces(id) ON DELETE SET NULL,
  edition text NULL CHECK (edition IS NULL OR edition IN ('christmas', 'new-year')),
  visit_count integer NOT NULL DEFAULT 1 CHECK (visit_count >= 1),
  first_visited_at timestamptz NOT NULL DEFAULT now(),
  last_visited_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT link_visitors_owner_visitor_diff CHECK (owner_id <> visitor_user_id),
  CONSTRAINT link_visitors_owner_visitor_unique UNIQUE (owner_id, visitor_user_id)
);

CREATE INDEX IF NOT EXISTS link_visitors_owner_last_idx
  ON public.link_visitors (owner_id, last_visited_at DESC);

CREATE INDEX IF NOT EXISTS link_visitors_visitor_idx
  ON public.link_visitors (visitor_user_id);

DROP TRIGGER IF EXISTS link_visitors_set_updated_at ON public.link_visitors;
CREATE TRIGGER link_visitors_set_updated_at
  BEFORE UPDATE ON public.link_visitors
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.link_visitors ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.link_visitors FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.link_visitors TO authenticated;
GRANT ALL ON public.link_visitors TO service_role;

DROP POLICY IF EXISTS link_visitors_select_owner ON public.link_visitors;
CREATE POLICY link_visitors_select_owner
  ON public.link_visitors
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

DROP POLICY IF EXISTS link_visitors_delete_owner ON public.link_visitors;
CREATE POLICY link_visitors_delete_owner
  ON public.link_visitors
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

-- Separate server-only table for unauthenticated visits prior to sign-in.
-- Stores only a 64-char SHA-256 cookie token hash (never raw IPs or PII).
CREATE TABLE IF NOT EXISTS public.anonymous_link_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  anon_token_hash text NOT NULL CHECK (anon_token_hash ~ '^[a-f0-9]{64}$'),
  source_type text NOT NULL CHECK (source_type IN ('share_link', 'invite_link')),
  source_code text NOT NULL CHECK (source_code ~ '^[A-Za-z0-9_-]{10,24}$'),
  source_space_id uuid NULL REFERENCES public.user_spaces(id) ON DELETE SET NULL,
  edition text NULL CHECK (edition IS NULL OR edition IN ('christmas', 'new-year')),
  visit_count integer NOT NULL DEFAULT 1 CHECK (visit_count >= 1),
  first_visited_at timestamptz NOT NULL DEFAULT now(),
  last_visited_at timestamptz NOT NULL DEFAULT now(),
  converted_user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  converted_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT anonymous_link_visits_unique UNIQUE (owner_id, anon_token_hash)
);

CREATE INDEX IF NOT EXISTS anonymous_link_visits_hash_idx
  ON public.anonymous_link_visits (anon_token_hash)
  WHERE converted_user_id IS NULL;

DROP TRIGGER IF EXISTS anonymous_link_visits_set_updated_at ON public.anonymous_link_visits;
CREATE TRIGGER anonymous_link_visits_set_updated_at
  BEFORE UPDATE ON public.anonymous_link_visits
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.anonymous_link_visits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.anonymous_link_visits FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.anonymous_link_visits TO service_role;

-- Atomic server-only RPC for authenticated visitor tracking & anonymous conversion
CREATE OR REPLACE FUNCTION public.record_authenticated_link_visit(
  p_owner_id uuid,
  p_visitor_user_id uuid,
  p_source_type text,
  p_source_code text,
  p_source_space_id uuid DEFAULT NULL,
  p_edition text DEFAULT NULL,
  p_first_visited_at timestamptz DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_now timestamptz := now();
  v_first timestamptz := COALESCE(p_first_visited_at, v_now);
BEGIN
  IF p_owner_id IS NULL OR p_visitor_user_id IS NULL OR p_owner_id = p_visitor_user_id THEN
    RETURN;
  END IF;

  INSERT INTO public.link_visitors (
    owner_id,
    visitor_user_id,
    source_type,
    source_code,
    source_space_id,
    edition,
    visit_count,
    first_visited_at,
    last_visited_at
  )
  VALUES (
    p_owner_id,
    p_visitor_user_id,
    p_source_type,
    p_source_code,
    p_source_space_id,
    p_edition,
    1,
    v_first,
    v_now
  )
  ON CONFLICT (owner_id, visitor_user_id) DO UPDATE
  SET
    visit_count = link_visitors.visit_count + 1,
    first_visited_at = LEAST(link_visitors.first_visited_at, EXCLUDED.first_visited_at),
    last_visited_at = GREATEST(link_visitors.last_visited_at, v_now),
    source_type = COALESCE(EXCLUDED.source_type, link_visitors.source_type),
    source_code = COALESCE(EXCLUDED.source_code, link_visitors.source_code),
    source_space_id = COALESCE(EXCLUDED.source_space_id, link_visitors.source_space_id),
    edition = COALESCE(EXCLUDED.edition, link_visitors.edition),
    updated_at = v_now;
END;
$$;

REVOKE ALL ON FUNCTION public.record_authenticated_link_visit(uuid, uuid, text, text, uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_authenticated_link_visit(uuid, uuid, text, text, uuid, text, timestamptz) TO service_role;

-- Atomic server-only RPC for anonymous visitor tracking prior to authentication
CREATE OR REPLACE FUNCTION public.record_anonymous_link_visit(
  p_owner_id uuid,
  p_anon_token_hash text,
  p_source_type text,
  p_source_code text,
  p_source_space_id uuid DEFAULT NULL,
  p_edition text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_now timestamptz := now();
BEGIN
  IF p_owner_id IS NULL OR p_anon_token_hash IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.anonymous_link_visits (
    owner_id,
    anon_token_hash,
    source_type,
    source_code,
    source_space_id,
    edition,
    visit_count,
    first_visited_at,
    last_visited_at
  )
  VALUES (
    p_owner_id,
    p_anon_token_hash,
    p_source_type,
    p_source_code,
    p_source_space_id,
    p_edition,
    1,
    v_now,
    v_now
  )
  ON CONFLICT (owner_id, anon_token_hash) DO UPDATE
  SET
    visit_count = anonymous_link_visits.visit_count + 1,
    last_visited_at = GREATEST(anonymous_link_visits.last_visited_at, v_now),
    source_type = COALESCE(EXCLUDED.source_type, anonymous_link_visits.source_type),
    source_code = COALESCE(EXCLUDED.source_code, anonymous_link_visits.source_code),
    source_space_id = COALESCE(EXCLUDED.source_space_id, anonymous_link_visits.source_space_id),
    edition = COALESCE(EXCLUDED.edition, anonymous_link_visits.edition),
    updated_at = v_now;
END;
$$;

REVOKE ALL ON FUNCTION public.record_anonymous_link_visit(uuid, text, text, text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_anonymous_link_visit(uuid, text, text, text, uuid, text) TO service_role;
