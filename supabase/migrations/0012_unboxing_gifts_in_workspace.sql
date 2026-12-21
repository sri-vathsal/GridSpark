-- 0012_unboxing_gifts_in_workspace.sql
-- Additive upgrade to public.unboxing_links so Christmas Unboxing gifts live
-- directly inside the existing Christmas friendship workspace — NO separate share link required.
-- Preserves all existing unboxing_links and unboxing_replies rows untouched.
--
-- Migration dependency: requires 0007 (unboxing_links, unboxing_replies, is_christmas_space_participant)
-- and 0009 (friendships, is_space_participant).
-- NOT auto-applied. Review before running in dear-2027-test Supabase SQL Editor.

ALTER TABLE public.unboxing_links
  ADD COLUMN IF NOT EXISTS gift_message text NULL CHECK (
    gift_message IS NULL OR char_length(btrim(gift_message)) BETWEEN 1 AND 1200
  ),
  ADD COLUMN IF NOT EXISTS unlock_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS sender_user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Backfill sender_user_id for existing owner-created gifts safely
UPDATE public.unboxing_links
SET sender_user_id = owner_id
WHERE sender_user_id IS NULL;

CREATE INDEX IF NOT EXISTS unboxing_links_sender_space_idx
  ON public.unboxing_links (space_id, sender_user_id, created_at DESC);

-- Allow accepted friendship participants to SELECT gifts inside their shared Christmas space
-- (strictly scoped via public.is_space_participant — never another friend's space).
DROP POLICY IF EXISTS unboxing_links_select_own ON public.unboxing_links;
CREATE POLICY unboxing_links_select_own
  ON public.unboxing_links
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = owner_id
    OR public.is_space_participant(space_id, (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS unboxing_replies_select_own ON public.unboxing_replies;
CREATE POLICY unboxing_replies_select_own
  ON public.unboxing_replies
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = owner_id
    OR public.is_space_participant(space_id, (SELECT auth.uid()))
  );
