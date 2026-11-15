-- ============================================================================
-- Security hardening migration
--
-- Fixes:
--  1. Blanket "anyone can read every profile" RLS policy.
--  2. Public couple-media bucket / world-readable storage policy.
--  3. Privileged SECURITY DEFINER functions callable by anon/authenticated.
--  4. search_path hijacking risk on SECURITY DEFINER functions.
--  5. Client-writable premium/Stripe columns.
--  6. Pairing search by wildcard (email enumeration).
-- ============================================================================

-- 1. Profiles: remove the blanket read policy. Partner/own reads are covered by
--    the scoped policies, and pairing search uses search_partner() below.
DROP POLICY IF EXISTS "Anyone can view profiles by couple_code" ON public.profiles;

-- 2. Couple media: private bucket, couple-scoped object policies.
UPDATE storage.buckets SET public = false WHERE id = 'couple-media';

DROP POLICY IF EXISTS "Public Access" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload media" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own files" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own files" ON storage.objects;

CREATE POLICY "Couple members can read their media"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'couple-media'
    AND (storage.foldername(name))[1] IN (
      SELECT c.id::text FROM public.couples c
      WHERE c.user1_id = auth.uid() OR c.user2_id = auth.uid()
    )
  );

CREATE POLICY "Couple members can upload their media"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'couple-media'
    AND (storage.foldername(name))[1] IN (
      SELECT c.id::text FROM public.couples c
      WHERE c.user1_id = auth.uid() OR c.user2_id = auth.uid()
    )
  );

CREATE POLICY "Couple members can update their media"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'couple-media'
    AND (storage.foldername(name))[1] IN (
      SELECT c.id::text FROM public.couples c
      WHERE c.user1_id = auth.uid() OR c.user2_id = auth.uid()
    )
  );

CREATE POLICY "Couple members can delete their media"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'couple-media'
    AND (storage.foldername(name))[1] IN (
      SELECT c.id::text FROM public.couples c
      WHERE c.user1_id = auth.uid() OR c.user2_id = auth.uid()
    )
  );

-- 3. Pin search_path on SECURITY DEFINER helpers (prevents search_path hijack).
DO $$
DECLARE
  fn RECORD;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS signature
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND p.proname IN (
        'is_couple_member',
        'get_message_couple_id',
        'get_list_couple_id',
        'send_due_scheduled_messages',
        'create_default_todo_list',
        'unpair_users',
        'toggle_message_star',
        'search_partner',
        'handle_new_user',
        'update_updated_at_column'
      )
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', fn.signature);
  END LOOP;
END $$;

-- 4. Pairing search: exact match only, minimal fields, authenticated callers only.
CREATE OR REPLACE FUNCTION public.search_partner(search_query TEXT)
RETURNS TABLE (
  user_id UUID,
  username TEXT,
  display_name TEXT,
  avatar_url TEXT,
  couple_code TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  normalized TEXT := lower(btrim(search_query));
BEGIN
  IF auth.uid() IS NULL OR length(normalized) < 3 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT p.user_id, p.username, p.display_name, p.avatar_url, p.couple_code
  FROM public.profiles p
  WHERE (lower(p.email) = normalized OR lower(p.username) = normalized)
    AND p.is_paired = false
    AND p.user_id <> auth.uid()
  LIMIT 5;
END;
$$;

REVOKE ALL ON FUNCTION public.search_partner(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.search_partner(TEXT) TO authenticated;

-- 5. Internal/privileged function execution rights.
REVOKE ALL ON FUNCTION public.send_due_scheduled_messages() FROM PUBLIC, anon, authenticated;
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'exec_sql'
  ) THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.exec_sql(TEXT) FROM PUBLIC, anon, authenticated';
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.unpair_users() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unpair_users() TO authenticated;

-- 6. Premium/Stripe columns are server-managed (webhook uses the service role,
--    which has no auth.uid() and is therefore allowed).
CREATE OR REPLACE FUNCTION public.protect_premium_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF NEW.is_premium IS DISTINCT FROM OLD.is_premium
      OR NEW.premium_until IS DISTINCT FROM OLD.premium_until
      OR NEW.stripe_customer_id IS DISTINCT FROM OLD.stripe_customer_id
      OR NEW.stripe_subscription_id IS DISTINCT FROM OLD.stripe_subscription_id THEN
      RAISE EXCEPTION 'premium fields are managed by the billing webhook';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_premium_columns ON public.couples;
CREATE TRIGGER protect_premium_columns
  BEFORE UPDATE ON public.couples
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_premium_columns();
