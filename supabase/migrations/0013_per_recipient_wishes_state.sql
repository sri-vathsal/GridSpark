-- 0013_per_recipient_wishes_state.sql
-- Additive, backward-compatible per-recipient tracking for shared Christmas wishes:
-- - The Unsaid Chapter notes (public.recipient_unsaid_states)
-- - Christmas Unboxing gifts (public.recipient_gift_states)
-- - Optional recipient_user_id scoping on public.unboxing_replies
--
-- Fixes the global "already opened" bug where one recipient opening a shared link
-- marked notes and gifts as opened for every other Gmail account.
--
-- ZERO deletions, ZERO drops, ZERO overwrites of existing owner records.
-- Dependencies: 0001 (profiles, set_updated_at), 0002 (user_spaces),
--               0003 (christmas_entries), 0007 (unboxing_links, unboxing_replies).

-- 1. Per-recipient opened tracking for The Unsaid Chapter notes
CREATE TABLE IF NOT EXISTS public.recipient_unsaid_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL REFERENCES public.user_spaces(id) ON DELETE CASCADE,
  entry_id uuid NOT NULL REFERENCES public.christmas_entries(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_opened boolean NOT NULL DEFAULT false,
  opened_at timestamptz NULL,
  last_opened_at timestamptz NOT NULL DEFAULT now(),
  open_count integer NOT NULL DEFAULT 1 CHECK (open_count >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT recipient_unsaid_states_unique UNIQUE (entry_id, recipient_user_id)
);

CREATE INDEX IF NOT EXISTS recipient_unsaid_states_space_recipient_idx
  ON public.recipient_unsaid_states (space_id, recipient_user_id);

CREATE TRIGGER recipient_unsaid_states_set_updated_at
  BEFORE UPDATE ON public.recipient_unsaid_states
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.recipient_unsaid_states ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.recipient_unsaid_states FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.recipient_unsaid_states TO authenticated;
GRANT ALL ON public.recipient_unsaid_states TO service_role;

DROP POLICY IF EXISTS recipient_unsaid_states_select_self_or_owner ON public.recipient_unsaid_states;
CREATE POLICY recipient_unsaid_states_select_self_or_owner
  ON public.recipient_unsaid_states
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = recipient_user_id
    OR EXISTS (
      SELECT 1
      FROM public.user_spaces s
      WHERE s.id = space_id
        AND s.owner_id = (SELECT auth.uid())
    )
  );

-- 2. Per-recipient opened/replied tracking for Christmas Unboxing gifts
CREATE TABLE IF NOT EXISTS public.recipient_gift_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL REFERENCES public.user_spaces(id) ON DELETE CASCADE,
  gift_id uuid NOT NULL REFERENCES public.unboxing_links(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'not_opened' CHECK (
    status IN ('not_opened', 'opened', 'replied')
  ),
  first_opened_at timestamptz NULL,
  last_opened_at timestamptz NULL,
  replied_at timestamptz NULL,
  open_count integer NOT NULL DEFAULT 0 CHECK (open_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT recipient_gift_states_unique UNIQUE (gift_id, recipient_user_id)
);

CREATE INDEX IF NOT EXISTS recipient_gift_states_space_recipient_idx
  ON public.recipient_gift_states (space_id, recipient_user_id);

CREATE TRIGGER recipient_gift_states_set_updated_at
  BEFORE UPDATE ON public.recipient_gift_states
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.recipient_gift_states ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.recipient_gift_states FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.recipient_gift_states TO authenticated;
GRANT ALL ON public.recipient_gift_states TO service_role;

DROP POLICY IF EXISTS recipient_gift_states_select_self_or_owner ON public.recipient_gift_states;
CREATE POLICY recipient_gift_states_select_self_or_owner
  ON public.recipient_gift_states
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = recipient_user_id
    OR EXISTS (
      SELECT 1
      FROM public.user_spaces s
      WHERE s.id = space_id
        AND s.owner_id = (SELECT auth.uid())
    )
  );

-- 3. Associate new authenticated gift replies with the specific recipient
--    (nullable for full backward compatibility with legacy replies).
ALTER TABLE public.unboxing_replies
  ADD COLUMN IF NOT EXISTS recipient_user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS unboxing_replies_gift_recipient_idx
  ON public.unboxing_replies (unboxing_link_id, recipient_user_id, created_at);

-- 4. Atomic, race-safe server-only RPCs for simultaneous multi-recipient opens
CREATE OR REPLACE FUNCTION public.record_recipient_unsaid_open(
  p_space_id uuid,
  p_entry_id uuid,
  p_recipient_user_id uuid
)
RETURNS TABLE (
  is_first_open boolean,
  is_opened boolean,
  opened_at timestamptz,
  open_count integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_now timestamptz := now();
  v_existed boolean := false;
  v_opened_at timestamptz;
  v_count integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.christmas_entries e
    WHERE e.id = p_entry_id
      AND e.space_id = p_space_id
      AND e.feature_key = 'unsaid_chapter'
  ) THEN
    RAISE EXCEPTION 'Unsaid note not found for space' USING ERRCODE = 'P0002';
  END IF;

  SELECT true INTO v_existed
  FROM public.recipient_unsaid_states r
  WHERE r.entry_id = p_entry_id
    AND r.recipient_user_id = p_recipient_user_id;

  INSERT INTO public.recipient_unsaid_states (
    space_id,
    entry_id,
    recipient_user_id,
    is_opened,
    opened_at,
    last_opened_at,
    open_count
  )
  VALUES (
    p_space_id,
    p_entry_id,
    p_recipient_user_id,
    true,
    v_now,
    v_now,
    1
  )
  ON CONFLICT (entry_id, recipient_user_id) DO UPDATE
  SET
    is_opened = true,
    opened_at = COALESCE(recipient_unsaid_states.opened_at, v_now),
    last_opened_at = v_now,
    open_count = recipient_unsaid_states.open_count + 1,
    updated_at = v_now
  RETURNING
    recipient_unsaid_states.opened_at,
    recipient_unsaid_states.open_count
  INTO v_opened_at, v_count;

  is_first_open := NOT COALESCE(v_existed, false);
  is_opened := true;
  opened_at := v_opened_at;
  open_count := v_count;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.record_recipient_unsaid_open(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_recipient_unsaid_open(uuid, uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.record_recipient_gift_open(
  p_space_id uuid,
  p_gift_id uuid,
  p_recipient_user_id uuid
)
RETURNS TABLE (
  is_first_open boolean,
  status text,
  first_opened_at timestamptz,
  open_count integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_now timestamptz := now();
  v_prev_first timestamptz := NULL;
  v_status text;
  v_first timestamptz;
  v_count integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.unboxing_links g
    WHERE g.id = p_gift_id
      AND g.space_id = p_space_id
  ) THEN
    RAISE EXCEPTION 'Gift not found for space' USING ERRCODE = 'P0002';
  END IF;

  SELECT r.first_opened_at INTO v_prev_first
  FROM public.recipient_gift_states r
  WHERE r.gift_id = p_gift_id
    AND r.recipient_user_id = p_recipient_user_id;

  INSERT INTO public.recipient_gift_states (
    space_id,
    gift_id,
    recipient_user_id,
    status,
    first_opened_at,
    last_opened_at,
    open_count
  )
  VALUES (
    p_space_id,
    p_gift_id,
    p_recipient_user_id,
    'opened',
    v_now,
    v_now,
    1
  )
  ON CONFLICT (gift_id, recipient_user_id) DO UPDATE
  SET
    status = CASE
      WHEN recipient_gift_states.status = 'replied' THEN 'replied'
      ELSE 'opened'
    END,
    first_opened_at = COALESCE(recipient_gift_states.first_opened_at, v_now),
    last_opened_at = v_now,
    open_count = recipient_gift_states.open_count + 1,
    updated_at = v_now
  RETURNING
    recipient_gift_states.status,
    recipient_gift_states.first_opened_at,
    recipient_gift_states.open_count
  INTO v_status, v_first, v_count;

  is_first_open := (v_prev_first IS NULL);
  status := v_status;
  first_opened_at := v_first;
  open_count := v_count;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.record_recipient_gift_open(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_recipient_gift_open(uuid, uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.record_recipient_gift_replied(
  p_space_id uuid,
  p_gift_id uuid,
  p_recipient_user_id uuid
)
RETURNS TABLE (
  status text,
  first_opened_at timestamptz,
  replied_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_now timestamptz := now();
  v_first timestamptz;
  v_replied timestamptz;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.unboxing_links g
    WHERE g.id = p_gift_id
      AND g.space_id = p_space_id
  ) THEN
    RAISE EXCEPTION 'Gift not found for space' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.recipient_gift_states (
    space_id,
    gift_id,
    recipient_user_id,
    status,
    first_opened_at,
    last_opened_at,
    replied_at,
    open_count
  )
  VALUES (
    p_space_id,
    p_gift_id,
    p_recipient_user_id,
    'replied',
    v_now,
    v_now,
    v_now,
    1
  )
  ON CONFLICT (gift_id, recipient_user_id) DO UPDATE
  SET
    status = 'replied',
    first_opened_at = COALESCE(recipient_gift_states.first_opened_at, v_now),
    last_opened_at = v_now,
    replied_at = v_now,
    updated_at = v_now
  RETURNING
    recipient_gift_states.first_opened_at,
    recipient_gift_states.replied_at
  INTO v_first, v_replied;

  status := 'replied';
  first_opened_at := v_first;
  replied_at := v_replied;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.record_recipient_gift_replied(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_recipient_gift_replied(uuid, uuid, uuid) TO service_role;
