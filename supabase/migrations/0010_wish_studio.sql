-- 0010_wish_studio.sql
-- Additive migration for GridSpark Wish Studio:
-- Standalone personalized greeting cards with unguessable public links (/wish/[shareCode]).
-- Completely separate from user_spaces, friendships, and guest /p/[shareCode] links.
--
-- Migration dependency: requires 0001 (profiles, set_updated_at).
-- NOT auto-applied. Review before running in dear-2027-test Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS public.wishes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  share_code text NOT NULL UNIQUE CHECK (share_code ~ '^[A-Za-z0-9_-]{10,24}$'),
  recipient_name text NOT NULL CHECK (char_length(btrim(recipient_name)) BETWEEN 1 AND 60),
  sender_name text NULL CHECK (sender_name IS NULL OR char_length(btrim(sender_name)) BETWEEN 1 AND 60),
  category text NOT NULL CHECK (
    category IN (
      'christmas',
      'new-year',
      'birthday',
      'friendship',
      'thank-you',
      'congratulations',
      'just-because'
    )
  ),
  template_key text NOT NULL CHECK (char_length(btrim(template_key)) BETWEEN 1 AND 40),
  background_theme text NOT NULL CHECK (char_length(btrim(background_theme)) BETWEEN 1 AND 40),
  typography_style text NOT NULL CHECK (
    typography_style IN ('classic-serif', 'modern-sans', 'royal-italic', 'festive-script')
  ),
  animation_style text NOT NULL CHECK (
    animation_style IN ('snowfall', 'fireworks', 'sparkles', 'confetti', 'gentle-glow', 'none')
  ),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 2 AND 1200),
  is_published boolean NOT NULL DEFAULT false,
  published_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wishes_owner_created_idx
  ON public.wishes (owner_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS wishes_published_share_code_idx
  ON public.wishes (share_code)
  WHERE is_published = true;

-- Prevent reassigning ownership, immutable share code, id, or created_at
CREATE OR REPLACE FUNCTION public.protect_wish_immutable_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Wish id cannot be modified' USING ERRCODE = '42501';
  END IF;
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'Wish owner_id cannot be reassigned' USING ERRCODE = '42501';
  END IF;
  IF NEW.share_code IS DISTINCT FROM OLD.share_code THEN
    RAISE EXCEPTION 'Wish share_code cannot be modified' USING ERRCODE = '42501';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Wish created_at cannot be modified' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS wishes_protect_immutable ON public.wishes;
CREATE TRIGGER wishes_protect_immutable
  BEFORE UPDATE ON public.wishes
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_wish_immutable_columns();

DROP TRIGGER IF EXISTS wishes_set_updated_at ON public.wishes;
CREATE TRIGGER wishes_set_updated_at
  BEFORE UPDATE ON public.wishes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.wishes ENABLE ROW LEVEL SECURITY;

-- Strict owner-only RLS for authenticated users.
-- Public visitors NEVER query public.wishes directly; published wishes are served
-- strictly through the server-side endpoint using service_role with zero private fields.
REVOKE ALL ON public.wishes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.wishes TO authenticated;
GRANT ALL ON public.wishes TO service_role;

DROP POLICY IF EXISTS wishes_select_own ON public.wishes;
CREATE POLICY wishes_select_own
  ON public.wishes
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

DROP POLICY IF EXISTS wishes_insert_own ON public.wishes;
CREATE POLICY wishes_insert_own
  ON public.wishes
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = owner_id);

DROP POLICY IF EXISTS wishes_update_own ON public.wishes;
CREATE POLICY wishes_update_own
  ON public.wishes
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

DROP POLICY IF EXISTS wishes_delete_own ON public.wishes;
CREATE POLICY wishes_delete_own
  ON public.wishes
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);
