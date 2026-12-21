-- 0003_christmas_entries.sql
-- Phase 3, Stage 2: Christmas Edition submissions (Unsaid Chapter, Friendship Tree, Secret Santa Detective, Friendship Awards).

CREATE TABLE public.christmas_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  edition text NOT NULL DEFAULT 'christmas' CHECK (edition = 'christmas'),
  feature_key text NOT NULL CHECK (
    feature_key IN (
      'unsaid_chapter',
      'friendship_tree',
      'secret_santa',
      'friendship_awards'
    )
  ),
  sender_user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_alias text NOT NULL CHECK (char_length(btrim(sender_alias)) BETWEEN 1 AND 32),
  is_anonymous boolean NOT NULL DEFAULT true,
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 2 AND 600),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (
    jsonb_typeof(payload) = 'object' AND pg_column_size(payload) <= 4096
  ),
  owner_guess text NULL CHECK (owner_guess IS NULL OR char_length(owner_guess) <= 40),
  is_opened boolean NOT NULL DEFAULT false,
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT christmas_entries_id_owner_unique UNIQUE (id, owner_id),
  CONSTRAINT christmas_entries_space_owner_edition_fk
    FOREIGN KEY (space_id, owner_id, edition)
    REFERENCES public.user_spaces(id, owner_id, edition)
    ON DELETE CASCADE
);

CREATE INDEX christmas_entries_space_feature_created_idx
  ON public.christmas_entries (space_id, feature_key, created_at DESC);

CREATE INDEX christmas_entries_owner_hidden_created_idx
  ON public.christmas_entries (owner_id, is_hidden, created_at DESC);

ALTER TABLE public.christmas_entries ENABLE ROW LEVEL SECURITY;

-- Guests never read or write directly; owners may only update moderation/reveal fields
REVOKE ALL ON public.christmas_entries FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.christmas_entries TO authenticated;
GRANT UPDATE (is_opened, is_hidden, owner_guess) ON public.christmas_entries TO authenticated;
GRANT ALL ON public.christmas_entries TO service_role;

CREATE POLICY christmas_entries_select_own
  ON public.christmas_entries
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE POLICY christmas_entries_update_own
  ON public.christmas_entries
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY christmas_entries_delete_own
  ON public.christmas_entries
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);
