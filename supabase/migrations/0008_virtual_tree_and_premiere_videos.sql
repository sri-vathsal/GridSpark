-- 0008_virtual_tree_and_premiere_videos.sql
-- Adds the shared interactive "Our Virtual Christmas Tree" experience
-- and private New Year Midnight Premiere surprise video metadata & timezone scheduling.

-- 1. Optional premiere timezone on user_spaces (preserves existing unlock_at & unboxing_unlocked behavior)
ALTER TABLE public.user_spaces
  ADD COLUMN IF NOT EXISTS premiere_timezone text NOT NULL DEFAULT 'Asia/Kolkata'
  CHECK (char_length(btrim(premiere_timezone)) BETWEEN 2 AND 80);

-- 2. Shared Virtual Christmas Tree settings per Christmas space
CREATE TABLE public.virtual_tree_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL UNIQUE REFERENCES public.user_spaces(id) ON DELETE CASCADE,
  theme text NOT NULL DEFAULT 'classic_christmas' CHECK (
    theme IN (
      'classic_christmas',
      'golden_christmas',
      'candy_cane',
      'winter_wonderland',
      'colorful_christmas'
    )
  ),
  lights_on boolean NOT NULL DEFAULT true,
  snowfall_on boolean NOT NULL DEFAULT true,
  star_greeting text NOT NULL DEFAULT 'Merry Christmas & Happy New Year 2027! Wishing our friendship endless warmth and magic.'
    CHECK (char_length(btrim(star_greeting)) BETWEEN 1 AND 200),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_by_user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.bump_virtual_tree_config_version()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Virtual tree config id cannot be modified' USING ERRCODE = '42501';
  END IF;
  IF NEW.space_id IS DISTINCT FROM OLD.space_id THEN
    RAISE EXCEPTION 'Virtual tree config space_id cannot be reassigned' USING ERRCODE = '42501';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Virtual tree config created_at cannot be modified' USING ERRCODE = '42501';
  END IF;
  NEW.version := OLD.version + 1;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.bump_virtual_tree_config_version() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bump_virtual_tree_config_version() TO authenticated, service_role;

CREATE TRIGGER virtual_tree_configs_before_update
  BEFORE UPDATE ON public.virtual_tree_configs
  FOR EACH ROW
  EXECUTE FUNCTION public.bump_virtual_tree_config_version();

ALTER TABLE public.virtual_tree_configs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.virtual_tree_configs FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.virtual_tree_configs TO authenticated;
GRANT ALL ON public.virtual_tree_configs TO service_role;

CREATE POLICY virtual_tree_configs_select_participant
  ON public.virtual_tree_configs
  FOR SELECT
  TO authenticated
  USING (public.is_christmas_space_participant(space_id, (SELECT auth.uid())));

CREATE POLICY virtual_tree_configs_insert_participant
  ON public.virtual_tree_configs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_christmas_space_participant(space_id, (SELECT auth.uid())));

CREATE POLICY virtual_tree_configs_update_participant
  ON public.virtual_tree_configs
  FOR UPDATE
  TO authenticated
  USING (public.is_christmas_space_participant(space_id, (SELECT auth.uid())))
  WITH CHECK (public.is_christmas_space_participant(space_id, (SELECT auth.uid())));

-- 3. Interactive Virtual Christmas Tree decorations (shared read, author edit/delete own)
CREATE TABLE public.virtual_tree_decorations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL REFERENCES public.user_spaces(id) ON DELETE CASCADE,
  author_user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name text NOT NULL CHECK (char_length(btrim(author_name)) BETWEEN 1 AND 40),
  author_initials text NULL CHECK (author_initials IS NULL OR char_length(btrim(author_initials)) BETWEEN 1 AND 6),
  decoration_type text NOT NULL CHECK (
    decoration_type IN ('ornament', 'star', 'bell', 'ribbon', 'gift_box')
  ),
  shape text NOT NULL DEFAULT 'bauble' CHECK (
    shape IN ('bauble', 'star', 'bell', 'heart', 'snowflake', 'ribbon', 'gift')
  ),
  color text NOT NULL DEFAULT 'crimson' CHECK (
    color IN ('crimson', 'gold', 'emerald', 'ivory', 'candy', 'ice_blue', 'violet', 'amber')
  ),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 400),
  photo_url text NULL CHECK (
    photo_url IS NULL OR (char_length(photo_url) <= 500 AND photo_url ~ '^https://')
  ),
  pos_x numeric(5,2) NOT NULL DEFAULT 50 CHECK (pos_x >= 8 AND pos_x <= 92),
  pos_y numeric(5,2) NOT NULL DEFAULT 50 CHECK (pos_y >= 8 AND pos_y <= 95),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX virtual_tree_decorations_space_created_idx
  ON public.virtual_tree_decorations (space_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.bump_virtual_tree_decoration_version()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Decoration id cannot be modified' USING ERRCODE = '42501';
  END IF;
  IF NEW.space_id IS DISTINCT FROM OLD.space_id THEN
    RAISE EXCEPTION 'Decoration space_id cannot be reassigned' USING ERRCODE = '42501';
  END IF;
  IF NEW.author_user_id IS DISTINCT FROM OLD.author_user_id THEN
    RAISE EXCEPTION 'Decoration author_user_id cannot be reassigned' USING ERRCODE = '42501';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Decoration created_at cannot be modified' USING ERRCODE = '42501';
  END IF;
  NEW.version := OLD.version + 1;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.bump_virtual_tree_decoration_version() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bump_virtual_tree_decoration_version() TO authenticated, service_role;

CREATE TRIGGER virtual_tree_decorations_before_update
  BEFORE UPDATE ON public.virtual_tree_decorations
  FOR EACH ROW
  EXECUTE FUNCTION public.bump_virtual_tree_decoration_version();

ALTER TABLE public.virtual_tree_decorations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.virtual_tree_decorations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.virtual_tree_decorations TO authenticated;
GRANT ALL ON public.virtual_tree_decorations TO service_role;

CREATE POLICY virtual_tree_decorations_select_participant
  ON public.virtual_tree_decorations
  FOR SELECT
  TO authenticated
  USING (public.is_christmas_space_participant(space_id, (SELECT auth.uid())));

CREATE POLICY virtual_tree_decorations_insert_own_participant
  ON public.virtual_tree_decorations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_christmas_space_participant(space_id, (SELECT auth.uid()))
    AND author_user_id = (SELECT auth.uid())
  );

CREATE POLICY virtual_tree_decorations_update_own_participant
  ON public.virtual_tree_decorations
  FOR UPDATE
  TO authenticated
  USING (
    public.is_christmas_space_participant(space_id, (SELECT auth.uid()))
    AND author_user_id = (SELECT auth.uid())
  )
  WITH CHECK (
    public.is_christmas_space_participant(space_id, (SELECT auth.uid()))
    AND author_user_id = (SELECT auth.uid())
  );

CREATE POLICY virtual_tree_decorations_delete_own_participant
  ON public.virtual_tree_decorations
  FOR DELETE
  TO authenticated
  USING (
    public.is_christmas_space_participant(space_id, (SELECT auth.uid()))
    AND author_user_id = (SELECT auth.uid())
  );

-- 4. Midnight Premiere surprise video metadata (private storage path never exposed to guests)
CREATE TABLE public.midnight_premiere_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL UNIQUE,
  owner_id uuid NOT NULL,
  edition text NOT NULL DEFAULT 'new-year' CHECK (edition = 'new-year'),
  storage_path text NOT NULL UNIQUE CHECK (char_length(storage_path) BETWEEN 10 AND 300),
  original_filename text NOT NULL CHECK (char_length(btrim(original_filename)) BETWEEN 1 AND 180),
  mime_type text NOT NULL CHECK (mime_type IN ('video/mp4')),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 52428800),
  duration_seconds numeric(10,2) NULL CHECK (
    duration_seconds IS NULL OR (duration_seconds > 0 AND duration_seconds <= 1800)
  ),
  greeting_message text NULL CHECK (
    greeting_message IS NULL OR char_length(btrim(greeting_message)) <= 500
  ),
  reveal_timezone text NOT NULL DEFAULT 'Asia/Kolkata' CHECK (
    char_length(btrim(reveal_timezone)) BETWEEN 2 AND 80
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT midnight_premiere_videos_space_owner_edition_fk
    FOREIGN KEY (space_id, owner_id, edition)
    REFERENCES public.user_spaces(id, owner_id, edition)
    ON DELETE CASCADE
);

CREATE INDEX midnight_premiere_videos_owner_idx
  ON public.midnight_premiere_videos (owner_id, space_id);

CREATE TRIGGER midnight_premiere_videos_protect_immutable
  BEFORE UPDATE ON public.midnight_premiere_videos
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_space_child_immutable_columns();

CREATE TRIGGER midnight_premiere_videos_set_updated_at
  BEFORE UPDATE ON public.midnight_premiere_videos
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.midnight_premiere_videos ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.midnight_premiere_videos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.midnight_premiere_videos TO authenticated;
GRANT ALL ON public.midnight_premiere_videos TO service_role;

CREATE POLICY midnight_premiere_videos_select_own
  ON public.midnight_premiere_videos
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);

CREATE POLICY midnight_premiere_videos_insert_own
  ON public.midnight_premiere_videos
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY midnight_premiere_videos_update_own
  ON public.midnight_premiere_videos
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id)
  WITH CHECK ((SELECT auth.uid()) = owner_id);

CREATE POLICY midnight_premiere_videos_delete_own
  ON public.midnight_premiere_videos
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id);
