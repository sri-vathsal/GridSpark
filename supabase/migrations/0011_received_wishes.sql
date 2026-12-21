-- 0011_received_wishes.sql
-- Additive migration for GridSpark interactive shared workspaces:
-- Allows public visitors opening /p/[shareCode] to send wishes directly to the
-- workspace owner without logging in, kept strictly separate from private
-- christmas_entries (Unsaid Chapter) and from public.wishes (migration 0010).
--
-- Migration dependency: requires 0001 (profiles) and 0002 (user_spaces).
-- NOT auto-applied. Review before running in dear-2027-test Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS public.received_wishes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL REFERENCES public.user_spaces(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  edition text NOT NULL CHECK (edition IN ('christmas', 'new-year')),
  sender_name text NOT NULL CHECK (char_length(btrim(sender_name)) BETWEEN 1 AND 60),
  category text NOT NULL DEFAULT 'other' CHECK (
    category IN (
      'christmas-wishes',
      'new-year-wishes',
      'friendship',
      'thank-you',
      'other'
    )
  ),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 2 AND 800),
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS received_wishes_space_created_idx
  ON public.received_wishes (space_id, created_at DESC);

CREATE INDEX IF NOT EXISTS received_wishes_owner_unread_idx
  ON public.received_wishes (owner_id, is_read, created_at DESC);

ALTER TABLE public.received_wishes ENABLE ROW LEVEL SECURITY;

-- Only server handlers (service_role) insert wishes from validated public share links.
-- Public visitors can NEVER read or write public.received_wishes directly.
-- Authenticated owners can SELECT, mark read/unread, and DELETE only their own wishes.
REVOKE ALL ON public.received_wishes FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.received_wishes TO authenticated;
GRANT UPDATE (is_read) ON public.received_wishes TO authenticated;
GRANT ALL ON public.received_wishes TO service_role;

DROP POLICY IF EXISTS received_wishes_select_own ON public.received_wishes;
CREATE POLICY received_wishes_select_own
  ON public.received_wishes
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

DROP POLICY IF EXISTS received_wishes_update_own ON public.received_wishes;
CREATE POLICY received_wishes_update_own
  ON public.received_wishes
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

DROP POLICY IF EXISTS received_wishes_delete_own ON public.received_wishes;
CREATE POLICY received_wishes_delete_own
  ON public.received_wishes
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);
