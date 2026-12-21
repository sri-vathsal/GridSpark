-- 0001_helpers_and_profiles.sql
-- Phase 3, Stage 2: Extensions, shared timestamp helper, and profiles with strict column protection.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- Shared updated_at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_updated_at() TO authenticated, service_role;

-- Shared student account profile across Christmas and New Year editions
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 40),
  avatar_url text NULL CHECK (avatar_url IS NULL OR char_length(avatar_url) <= 300),
  student_tag text NULL CHECK (student_tag IS NULL OR char_length(student_tag) <= 40),
  preferred_edition text NOT NULL DEFAULT 'new-year' CHECK (preferred_edition IN ('christmas', 'new-year')),
  is_premium boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Column-level grants: authenticated users can never INSERT/UPDATE is_premium, id (on UPDATE), or created_at
REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT INSERT (id, username, display_name, avatar_url, student_tag, preferred_edition)
  ON public.profiles TO authenticated;
GRANT UPDATE (username, display_name, avatar_url, student_tag, preferred_edition)
  ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

CREATE POLICY profiles_select_own
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = id);

CREATE POLICY profiles_insert_own
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id AND is_premium = false);

CREATE POLICY profiles_update_own
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

-- Second-layer trigger guard (SECURITY INVOKER — never uses SECURITY DEFINER role bypass)
CREATE OR REPLACE FUNCTION public.protect_profile_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_jwt_role text := nullif(current_setting('request.jwt.claim.role', true), '');
  v_pg_role text := nullif(current_setting('role', true), '');
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Profile id cannot be modified' USING ERRCODE = '42501';
  END IF;

  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Profile created_at cannot be modified' USING ERRCODE = '42501';
  END IF;

  IF NEW.is_premium IS DISTINCT FROM OLD.is_premium THEN
    IF v_jwt_role IS DISTINCT FROM 'service_role' AND v_pg_role IS DISTINCT FROM 'service_role' THEN
      RAISE EXCEPTION 'is_premium can only be modified by service_role' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_profile_columns() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.protect_profile_columns() TO authenticated, service_role;

CREATE TRIGGER profiles_protect_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_columns();

CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Collision-safe auth.users -> profiles bootstrap trigger
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_raw_display text;
  v_display_name text;
  v_raw_handle text;
  v_base text;
  v_candidate text;
  v_attempt integer := 0;
BEGIN
  -- Idempotency check if profile already exists
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id) THEN
    RETURN NEW;
  END IF;

  v_raw_display := coalesce(
    nullif(btrim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(NEW.raw_user_meta_data ->> 'name'), ''),
    nullif(btrim(split_part(coalesce(NEW.email, ''), '@', 1)), ''),
    'DEAR 2027 Student'
  );
  v_display_name := left(v_raw_display, 40);
  IF char_length(btrim(v_display_name)) = 0 THEN
    v_display_name := 'DEAR 2027 Student';
  END IF;

  v_raw_handle := coalesce(
    nullif(btrim(NEW.raw_user_meta_data ->> 'username'), ''),
    nullif(btrim(split_part(coalesce(NEW.email, ''), '@', 1)), ''),
    'user'
  );

  v_base := lower(regexp_replace(v_raw_handle, '[^a-zA-Z0-9_]+', '_', 'g'));
  v_base := regexp_replace(v_base, '_+', '_', 'g');
  v_base := trim(both '_' from v_base);

  IF char_length(v_base) = 0 THEN
    v_base := 'user';
  END IF;

  -- First candidate uses readable sanitized handle + random 8-hex suffix (max 23 chars, valid regex)
  v_candidate := left(v_base, 14) || '_' || substr(md5(NEW.id::text || ':' || clock_timestamp()::text || ':' || random()::text), 1, 8);

  LOOP
    v_attempt := v_attempt + 1;
    BEGIN
      INSERT INTO public.profiles (id, username, display_name)
      VALUES (NEW.id, v_candidate, v_display_name)
      ON CONFLICT (id) DO NOTHING;

      RETURN NEW;
    EXCEPTION
      WHEN unique_violation THEN
        IF EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id) THEN
          RETURN NEW;
        END IF;
        IF v_attempt >= 12 THEN
          RAISE EXCEPTION 'Unable to allocate unique username for user %', NEW.id USING ERRCODE = '23505';
        END IF;
        -- Collision-safe 22-char lowercase alphanumeric fallback (16^20 namespace)
        v_candidate := 'u_' || substr(
          md5(NEW.id::text || ':' || v_attempt::text || ':' || clock_timestamp()::text || ':' || random()::text),
          1,
          20
        );
    END;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
