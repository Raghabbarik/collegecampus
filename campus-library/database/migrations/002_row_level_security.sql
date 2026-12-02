-- 002_row_level_security.sql
-- Enables Row Level Security on all tables and defines strict access policies.
-- Note: The Express backend uses SUPABASE_SERVICE_ROLE_KEY which bypasses RLS after verifying
-- admin JWTs and active admin records server-side.

CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admins a
    WHERE a.auth_user_id = auth.uid()
      AND a.is_active = TRUE
  );
$$;

-- Enable RLS on all tables
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.semesters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.downloads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Admins: an authenticated user can read their own admin row; active admins can view admins
DROP POLICY IF EXISTS "Admins can view own profile" ON public.admins;
CREATE POLICY "Admins can view own profile"
  ON public.admins FOR SELECT
  TO authenticated
  USING (auth_user_id = auth.uid() OR public.is_active_admin());

-- Academic metadata: active admins have full access
DROP POLICY IF EXISTS "Active admins manage departments" ON public.departments;
CREATE POLICY "Active admins manage departments"
  ON public.departments FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Active admins manage academic_years" ON public.academic_years;
CREATE POLICY "Active admins manage academic_years"
  ON public.academic_years FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Active admins manage semesters" ON public.semesters;
CREATE POLICY "Active admins manage semesters"
  ON public.semesters FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Active admins manage subjects" ON public.subjects;
CREATE POLICY "Active admins manage subjects"
  ON public.subjects FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Active admins manage document_categories" ON public.document_categories;
CREATE POLICY "Active admins manage document_categories"
  ON public.document_categories FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- Documents: active admins manage documents
DROP POLICY IF EXISTS "Active admins manage documents" ON public.documents;
CREATE POLICY "Active admins manage documents"
  ON public.documents FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

-- Telegram users, downloads, channel posts, bot settings, activity logs: active admins read/manage
DROP POLICY IF EXISTS "Active admins manage telegram_users" ON public.telegram_users;
CREATE POLICY "Active admins manage telegram_users"
  ON public.telegram_users FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Active admins manage downloads" ON public.downloads;
CREATE POLICY "Active admins manage downloads"
  ON public.downloads FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Active admins manage channel_posts" ON public.channel_posts;
CREATE POLICY "Active admins manage channel_posts"
  ON public.channel_posts FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Active admins manage bot_settings" ON public.bot_settings;
CREATE POLICY "Active admins manage bot_settings"
  ON public.bot_settings FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

DROP POLICY IF EXISTS "Active admins read activity_logs" ON public.activity_logs;
CREATE POLICY "Active admins read activity_logs"
  ON public.activity_logs FOR SELECT
  TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS "Active admins insert activity_logs" ON public.activity_logs;
CREATE POLICY "Active admins insert activity_logs"
  ON public.activity_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_admin());
