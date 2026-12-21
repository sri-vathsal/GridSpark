-- 0007_shared_tree_awards_and_unboxing.sql
-- Shared two-participant Friendship Tree, two-sided Friendship Awards,
-- and Christmas Unboxing link-opening status + private recipient replies.

-- 1. Two-participant friendship connection per Christmas space
CREATE TABLE public.friendship_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL UNIQUE,
  owner_id uuid NOT NULL,
  edition text NOT NULL DEFAULT 'christmas' CHECK (edition = 'christmas'),
  partner_user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  invite_code text NOT NULL UNIQUE CHECK (invite_code ~ '^[A-Za-z0-9_-]{10,24}$'),
  joined_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT friendship_connections_owner_partner_diff
    CHECK (partner_user_id IS NULL OR partner_user_id <> owner_id),
  CONSTRAINT friendship_connections_space_owner_edition_fk
    FOREIGN KEY (space_id, owner_id, edition)
    REFERENCES public.user_spaces(id, owner_id, edition)
    ON DELETE CASCADE
);

CREATE INDEX friendship_connections_partner_idx
  ON public.friendship_connections (partner_user_id)
  WHERE partner_user_id IS NOT NULL;

CREATE INDEX friendship_connections_owner_idx
  ON public.friendship_connections (owner_id);

ALTER TABLE public.friendship_connections ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.friendship_connections FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.friendship_connections TO authenticated;
GRANT ALL ON public.friendship_connections TO service_role;

CREATE POLICY friendship_connections_select_participant
  ON public.friendship_connections
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = owner_id
    OR (SELECT auth.uid()) = partner_user_id
  );

CREATE POLICY friendship_connections_insert_own
  ON public.friendship_connections
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY friendship_connections_update_own
  ON public.friendship_connections
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY friendship_connections_delete_own
  ON public.friendship_connections
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE TRIGGER friendship_connections_set_updated_at
  BEFORE UPDATE ON public.friendship_connections
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Helper: checks if a user is either owner or linked partner of a Christmas space
CREATE OR REPLACE FUNCTION public.is_christmas_space_participant(
  p_space_id uuid,
  p_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_spaces us
    WHERE us.id = p_space_id
      AND us.edition = 'christmas'
      AND (
        us.owner_id = p_user_id
        OR EXISTS (
          SELECT 1
          FROM public.friendship_connections fc
          WHERE fc.space_id = us.id
            AND fc.partner_user_id = p_user_id
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.is_christmas_space_participant(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_christmas_space_participant(uuid, uuid) TO authenticated, service_role;

-- 2. Shared Friendship Tree items (with optimistic concurrency `version`)
CREATE TABLE public.friendship_tree_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL REFERENCES public.user_spaces(id) ON DELETE CASCADE,
  author_user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name text NOT NULL CHECK (char_length(btrim(author_name)) BETWEEN 1 AND 40),
  item_type text NOT NULL CHECK (item_type IN ('ornament', 'memory', 'milestone', 'photo')),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 80),
  content text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 600),
  ornament_style text NULL CHECK (ornament_style IS NULL OR char_length(btrim(ornament_style)) BETWEEN 1 AND 40),
  milestone_date date NULL,
  photo_url text NULL CHECK (
    photo_url IS NULL OR (char_length(photo_url) <= 500 AND photo_url ~ '^https://')
  ),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX friendship_tree_items_space_created_idx
  ON public.friendship_tree_items (space_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.bump_friendship_tree_item_version()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Tree item id cannot be modified' USING ERRCODE = '42501';
  END IF;
  IF NEW.space_id IS DISTINCT FROM OLD.space_id THEN
    RAISE EXCEPTION 'Tree item space_id cannot be reassigned' USING ERRCODE = '42501';
  END IF;
  IF NEW.author_user_id IS DISTINCT FROM OLD.author_user_id THEN
    RAISE EXCEPTION 'Tree item author_user_id cannot be reassigned' USING ERRCODE = '42501';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Tree item created_at cannot be modified' USING ERRCODE = '42501';
  END IF;
  NEW.version := OLD.version + 1;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.bump_friendship_tree_item_version() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bump_friendship_tree_item_version() TO authenticated, service_role;

CREATE TRIGGER friendship_tree_items_before_update
  BEFORE UPDATE ON public.friendship_tree_items
  FOR EACH ROW
  EXECUTE FUNCTION public.bump_friendship_tree_item_version();

ALTER TABLE public.friendship_tree_items ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.friendship_tree_items FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.friendship_tree_items TO authenticated;
GRANT ALL ON public.friendship_tree_items TO service_role;

CREATE POLICY friendship_tree_select_participant
  ON public.friendship_tree_items
  FOR SELECT
  TO authenticated
  USING (public.is_christmas_space_participant(space_id, (SELECT auth.uid())));

CREATE POLICY friendship_tree_insert_participant
  ON public.friendship_tree_items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_christmas_space_participant(space_id, (SELECT auth.uid()))
    AND author_user_id = (SELECT auth.uid())
  );

CREATE POLICY friendship_tree_update_participant
  ON public.friendship_tree_items
  FOR UPDATE
  TO authenticated
  USING (public.is_christmas_space_participant(space_id, (SELECT auth.uid())))
  WITH CHECK (public.is_christmas_space_participant(space_id, (SELECT auth.uid())));

CREATE POLICY friendship_tree_delete_participant
  ON public.friendship_tree_items
  FOR DELETE
  TO authenticated
  USING (public.is_christmas_space_participant(space_id, (SELECT auth.uid())));

-- 3. Two-sided Friendship Awards (predefined + custom + reveal + certificates)
CREATE TABLE public.friendship_awards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL REFERENCES public.user_spaces(id) ON DELETE CASCADE,
  sender_user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  recipient_user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_name text NOT NULL CHECK (char_length(btrim(sender_name)) BETWEEN 1 AND 40),
  recipient_name text NOT NULL CHECK (char_length(btrim(recipient_name)) BETWEEN 1 AND 40),
  award_key text NULL CHECK (award_key IS NULL OR char_length(btrim(award_key)) BETWEEN 1 AND 60),
  category text NOT NULL CHECK (category IN ('funny', 'friendship', 'special')),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 80),
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 2 AND 200),
  personal_message text NULL CHECK (personal_message IS NULL OR char_length(btrim(personal_message)) <= 500),
  is_custom boolean NOT NULL DEFAULT false,
  is_revealed boolean NOT NULL DEFAULT false,
  revealed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX friendship_awards_space_created_idx
  ON public.friendship_awards (space_id, created_at DESC);

ALTER TABLE public.friendship_awards ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.friendship_awards FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.friendship_awards TO authenticated;
GRANT UPDATE (is_revealed, revealed_at) ON public.friendship_awards TO authenticated;
GRANT ALL ON public.friendship_awards TO service_role;

CREATE POLICY friendship_awards_select_participant
  ON public.friendship_awards
  FOR SELECT
  TO authenticated
  USING (public.is_christmas_space_participant(space_id, (SELECT auth.uid())));

CREATE POLICY friendship_awards_insert_participant
  ON public.friendship_awards
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_christmas_space_participant(space_id, (SELECT auth.uid()))
    AND sender_user_id = (SELECT auth.uid())
  );

CREATE POLICY friendship_awards_update_participant
  ON public.friendship_awards
  FOR UPDATE
  TO authenticated
  USING (public.is_christmas_space_participant(space_id, (SELECT auth.uid())))
  WITH CHECK (public.is_christmas_space_participant(space_id, (SELECT auth.uid())));

CREATE POLICY friendship_awards_delete_sender_or_owner
  ON public.friendship_awards
  FOR DELETE
  TO authenticated
  USING (
    (SELECT auth.uid()) = sender_user_id
    OR EXISTS (
      SELECT 1 FROM public.user_spaces us
      WHERE us.id = space_id AND us.owner_id = (SELECT auth.uid())
    )
  );

-- 4. Christmas Unboxing Links & Private Recipient Replies
CREATE TABLE public.unboxing_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  edition text NOT NULL DEFAULT 'christmas' CHECK (edition = 'christmas'),
  recipient_label text NOT NULL CHECK (char_length(btrim(recipient_label)) BETWEEN 1 AND 60),
  link_token text NOT NULL UNIQUE CHECK (link_token ~ '^[A-Za-z0-9_-]{10,24}$'),
  is_default boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'not_opened' CHECK (status IN ('not_opened', 'opened', 'replied')),
  first_opened_at timestamptz NULL,
  last_opened_at timestamptz NULL,
  open_count integer NOT NULL DEFAULT 0 CHECK (open_count >= 0),
  replied_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT unboxing_links_space_owner_edition_fk
    FOREIGN KEY (space_id, owner_id, edition)
    REFERENCES public.user_spaces(id, owner_id, edition)
    ON DELETE CASCADE
);

CREATE UNIQUE INDEX unboxing_links_one_default_per_space_idx
  ON public.unboxing_links (space_id)
  WHERE is_default = true;

CREATE INDEX unboxing_links_owner_space_idx
  ON public.unboxing_links (owner_id, space_id, created_at DESC);

CREATE TRIGGER unboxing_links_set_updated_at
  BEFORE UPDATE ON public.unboxing_links
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.unboxing_links ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.unboxing_links FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.unboxing_links TO authenticated;
GRANT UPDATE (recipient_label) ON public.unboxing_links TO authenticated;
GRANT ALL ON public.unboxing_links TO service_role;

CREATE POLICY unboxing_links_select_own
  ON public.unboxing_links
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE POLICY unboxing_links_insert_own
  ON public.unboxing_links
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY unboxing_links_update_own
  ON public.unboxing_links
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY unboxing_links_delete_own
  ON public.unboxing_links
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE TABLE public.unboxing_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unboxing_link_id uuid NOT NULL REFERENCES public.unboxing_links(id) ON DELETE CASCADE,
  space_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  edition text NOT NULL DEFAULT 'christmas' CHECK (edition = 'christmas'),
  sender_alias text NOT NULL DEFAULT 'Someone Special' CHECK (char_length(btrim(sender_alias)) BETWEEN 1 AND 32),
  reply_message text NOT NULL CHECK (char_length(btrim(reply_message)) BETWEEN 2 AND 600),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT unboxing_replies_space_owner_edition_fk
    FOREIGN KEY (space_id, owner_id, edition)
    REFERENCES public.user_spaces(id, owner_id, edition)
    ON DELETE CASCADE
);

CREATE INDEX unboxing_replies_link_created_idx
  ON public.unboxing_replies (unboxing_link_id, created_at DESC);

CREATE INDEX unboxing_replies_owner_space_idx
  ON public.unboxing_replies (owner_id, space_id, created_at DESC);

ALTER TABLE public.unboxing_replies ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.unboxing_replies FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.unboxing_replies TO authenticated;
GRANT ALL ON public.unboxing_replies TO service_role;

CREATE POLICY unboxing_replies_select_own
  ON public.unboxing_replies
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE POLICY unboxing_replies_delete_own
  ON public.unboxing_replies
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

-- 5. Safe non-destructive backfill of any legacy Friendship Tree & Awards entries
INSERT INTO public.friendship_tree_items (
  id,
  space_id,
  author_user_id,
  author_name,
  item_type,
  title,
  content,
  ornament_style,
  created_at,
  updated_at
)
SELECT
  ce.id,
  ce.space_id,
  ce.sender_user_id,
  ce.sender_alias,
  'ornament',
  COALESCE(NULLIF(btrim(ce.payload->>'ornament'), ''), 'Tree Memory'),
  ce.message,
  NULLIF(btrim(ce.payload->>'ornament'), ''),
  ce.created_at,
  ce.created_at
FROM public.christmas_entries ce
WHERE ce.feature_key = 'friendship_tree'
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.friendship_awards (
  id,
  space_id,
  sender_user_id,
  recipient_user_id,
  sender_name,
  recipient_name,
  award_key,
  category,
  title,
  description,
  personal_message,
  is_custom,
  is_revealed,
  created_at
)
SELECT
  ce.id,
  ce.space_id,
  ce.sender_user_id,
  ce.owner_id,
  ce.sender_alias,
  COALESCE(p.display_name, 'Friend'),
  NULL,
  'friendship',
  COALESCE(NULLIF(btrim(ce.payload->>'award_title'), ''), 'Friendship Award'),
  'A heartfelt friendship recognition.',
  ce.message,
  true,
  ce.is_opened,
  ce.created_at
FROM public.christmas_entries ce
LEFT JOIN public.profiles p ON p.id = ce.owner_id
WHERE ce.feature_key = 'friendship_awards'
ON CONFLICT (id) DO NOTHING;
