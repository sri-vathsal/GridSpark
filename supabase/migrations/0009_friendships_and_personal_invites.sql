-- 0009_friendships_and_personal_invites.sql
-- Additive multi-friend architecture for GridSpark:
-- 1. One permanent personal invite code per account (public.personal_invite_codes)
-- 2. Independent pairwise friendships (public.friendships)
-- 3. Optional friendship_id binding on public.user_spaces with partial unique indexes
--    so personal spaces AND per-friend Christmas/New Year spaces coexist safely.
-- 4. Immutability protection for user_spaces.friendship_id.
-- 5. Strictly additive — does NOT delete existing spaces, guest share links, or user data.
--
-- Migration order dependency: requires 0001 (profiles, set_updated_at), 0002 (user_spaces),
-- and 0007 (friendship_connections).
-- NOT auto-applied. Review before running in dear-2027-test Supabase SQL Editor.

-- 1. Permanent personal invitation link per user account
CREATE TABLE IF NOT EXISTS public.personal_invite_codes (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  invite_code text NOT NULL UNIQUE CHECK (invite_code ~ '^[A-Za-z0-9_-]{10,24}$'),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.personal_invite_codes ENABLE ROW LEVEL SECURITY;

-- Only server handlers (service_role) create or rotate personal invite codes.
-- Owners may only SELECT their own code directly.
REVOKE ALL ON public.personal_invite_codes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.personal_invite_codes TO authenticated;
GRANT ALL ON public.personal_invite_codes TO service_role;

DROP POLICY IF EXISTS personal_invite_codes_insert_own ON public.personal_invite_codes;
DROP POLICY IF EXISTS personal_invite_codes_update_own ON public.personal_invite_codes;
DROP POLICY IF EXISTS personal_invite_codes_select_own ON public.personal_invite_codes;
CREATE POLICY personal_invite_codes_select_own
  ON public.personal_invite_codes
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 2. Pairwise friendships (independent connection per pair of accounts)
CREATE TABLE IF NOT EXISTS public.friendships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  friend_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'accepted' CHECK (status IN ('pending', 'accepted')),
  source_invite_code text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT friendships_owner_friend_diff CHECK (owner_id <> friend_id)
);

-- Bidirectional uniqueness via expression index (prevents both A->B and B->A duplicates)
CREATE UNIQUE INDEX IF NOT EXISTS friendships_pair_unique_idx
  ON public.friendships (LEAST(owner_id, friend_id), GREATEST(owner_id, friend_id));

CREATE INDEX IF NOT EXISTS friendships_owner_idx
  ON public.friendships (owner_id, status);

CREATE INDEX IF NOT EXISTS friendships_friend_idx
  ON public.friendships (friend_id, status);

ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;

-- Only server handlers (service_role) INSERT or UPDATE friendships after validating
-- personal invite codes. Authenticated participants may only SELECT or DELETE their own.
REVOKE ALL ON public.friendships FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.friendships TO authenticated;
GRANT ALL ON public.friendships TO service_role;

DROP POLICY IF EXISTS friendships_insert_participant ON public.friendships;
DROP POLICY IF EXISTS friendships_update_participant ON public.friendships;
DROP POLICY IF EXISTS friendships_select_participant ON public.friendships;
CREATE POLICY friendships_select_participant
  ON public.friendships
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = owner_id
    OR (SELECT auth.uid()) = friend_id
  );

DROP POLICY IF EXISTS friendships_delete_participant ON public.friendships;
CREATE POLICY friendships_delete_participant
  ON public.friendships
  FOR DELETE
  TO authenticated
  USING (
    (SELECT auth.uid()) = owner_id
    OR (SELECT auth.uid()) = friend_id
  );

DROP TRIGGER IF EXISTS friendships_set_updated_at ON public.friendships;
CREATE TRIGGER friendships_set_updated_at
  BEFORE UPDATE ON public.friendships
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. Bind optional friendship_id on user_spaces and replace rigid unique constraint
--    with partial unique indexes so personal spaces and per-friend spaces coexist.
ALTER TABLE public.user_spaces
  ADD COLUMN IF NOT EXISTS friendship_id uuid NULL
  REFERENCES public.friendships(id) ON DELETE CASCADE;

ALTER TABLE public.user_spaces
  DROP CONSTRAINT IF EXISTS user_spaces_owner_edition_year_unique;

CREATE UNIQUE INDEX IF NOT EXISTS user_spaces_personal_unique_idx
  ON public.user_spaces (owner_id, edition, season_year)
  WHERE friendship_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS user_spaces_friendship_unique_idx
  ON public.user_spaces (friendship_id, edition, season_year)
  WHERE friendship_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS user_spaces_friendship_idx
  ON public.user_spaces (friendship_id)
  WHERE friendship_id IS NOT NULL;

-- Extend immutability guard so user_spaces.friendship_id can never be reassigned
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
  IF NEW.friendship_id IS DISTINCT FROM OLD.friendship_id THEN
    RAISE EXCEPTION 'Space friendship_id cannot be reassigned' USING ERRCODE = '42501';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Space created_at cannot be modified' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

-- 4. Shared helper to authorize either participant of a friendship-linked space
CREATE OR REPLACE FUNCTION public.is_space_participant(
  p_space_id uuid,
  p_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT p_user_id IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.user_spaces us
    LEFT JOIN public.friendships f ON f.id = us.friendship_id
    WHERE us.id = p_space_id
      AND (
        us.owner_id = p_user_id
        OR (
          us.friendship_id IS NOT NULL
          AND f.status = 'accepted'
          AND (f.owner_id = p_user_id OR f.friend_id = p_user_id)
        )
        OR (
          us.edition = 'christmas'
          AND EXISTS (
            SELECT 1
            FROM public.friendship_connections fc
            WHERE fc.space_id = us.id
              AND fc.partner_user_id = p_user_id
          )
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.is_space_participant(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_space_participant(uuid, uuid) TO authenticated, service_role;

-- Allow accepted friendship participants to SELECT their shared user_spaces row (never others)
DROP POLICY IF EXISTS user_spaces_select_own ON public.user_spaces;
CREATE POLICY user_spaces_select_own
  ON public.user_spaces
  FOR SELECT
  TO authenticated
  USING (public.is_space_participant(id, (SELECT auth.uid())));
