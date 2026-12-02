-- 001_initial_schema.sql
-- Campus Library – Initial PostgreSQL Schema
-- Requires PostgreSQL 14+ (Supabase standard)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Shared updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 1. Admins (linked to Supabase Auth auth.users)
CREATE TABLE public.admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('super_admin', 'admin', 'editor')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_admins_auth_user_id ON public.admins(auth_user_id);
CREATE INDEX idx_admins_email ON public.admins(email);

CREATE TRIGGER trg_admins_updated_at
  BEFORE UPDATE ON public.admins
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Departments
CREATE TABLE public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_departments_code ON public.departments(code);
CREATE INDEX idx_departments_is_active ON public.departments(is_active);

CREATE TRIGGER trg_departments_updated_at
  BEFORE UPDATE ON public.departments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Academic Years (e.g., 1st Year, 2nd Year, or 2024-2025)
CREATE TABLE public.academic_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  year_number INTEGER NOT NULL CHECK (year_number >= 1 AND year_number <= 10),
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_academic_years_sort ON public.academic_years(sort_order, year_number);

CREATE TRIGGER trg_academic_years_updated_at
  BEFORE UPDATE ON public.academic_years
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Semesters
CREATE TABLE public.semesters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year_id UUID NOT NULL REFERENCES public.academic_years(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  semester_number INTEGER NOT NULL CHECK (semester_number >= 1 AND semester_number <= 16),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_semesters_year_number UNIQUE (academic_year_id, semester_number)
);

CREATE INDEX idx_semesters_academic_year_id ON public.semesters(academic_year_id);
CREATE INDEX idx_semesters_number ON public.semesters(semester_number);

CREATE TRIGGER trg_semesters_updated_at
  BEFORE UPDATE ON public.semesters
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Subjects
CREATE TABLE public.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  academic_year_id UUID NOT NULL REFERENCES public.academic_years(id) ON DELETE RESTRICT,
  semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_subject_dept_sem_code UNIQUE (department_id, semester_id, code)
);

CREATE INDEX idx_subjects_department_id ON public.subjects(department_id);
CREATE INDEX idx_subjects_academic_year_id ON public.subjects(academic_year_id);
CREATE INDEX idx_subjects_semester_id ON public.subjects(semester_id);
CREATE INDEX idx_subjects_code ON public.subjects(code);

CREATE TRIGGER trg_subjects_updated_at
  BEFORE UPDATE ON public.subjects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Document Categories
CREATE TABLE public.document_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_document_categories_slug ON public.document_categories(slug);

CREATE TRIGGER trg_document_categories_updated_at
  BEFORE UPDATE ON public.document_categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Documents
CREATE TABLE public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  permanent_id TEXT NOT NULL UNIQUE DEFAULT ('DOC-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', '') FROM 1 FOR 10))),
  title TEXT NOT NULL,
  description TEXT,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  academic_year_id UUID NOT NULL REFERENCES public.academic_years(id) ON DELETE RESTRICT,
  semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE RESTRICT,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE RESTRICT,
  category_id UUID NOT NULL REFERENCES public.document_categories(id) ON DELETE RESTRICT,
  exam_year INTEGER CHECK (exam_year IS NULL OR (exam_year >= 1980 AND exam_year <= 2100)),
  file_name TEXT NOT NULL,
  storage_bucket TEXT NOT NULL DEFAULT 'study-materials',
  storage_path TEXT NOT NULL UNIQUE,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0),
  mime_type TEXT NOT NULL DEFAULT 'application/pdf' CHECK (mime_type = 'application/pdf'),
  telegram_file_id TEXT,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  download_count INTEGER NOT NULL DEFAULT 0,
  uploaded_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_documents_department_id ON public.documents(department_id);
CREATE INDEX idx_documents_academic_year_id ON public.documents(academic_year_id);
CREATE INDEX idx_documents_semester_id ON public.documents(semester_id);
CREATE INDEX idx_documents_subject_id ON public.documents(subject_id);
CREATE INDEX idx_documents_category_id ON public.documents(category_id);
CREATE INDEX idx_documents_exam_year ON public.documents(exam_year);
CREATE INDEX idx_documents_is_published ON public.documents(is_published);
CREATE INDEX idx_documents_created_at ON public.documents(created_at DESC);
CREATE INDEX idx_documents_search_title ON public.documents USING GIN (to_tsvector('english', COALESCE(title, '') || ' ' || COALESCE(description, '')));

CREATE TRIGGER trg_documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Telegram Users
CREATE TABLE public.telegram_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  telegram_id BIGINT NOT NULL UNIQUE,
  username TEXT,
  first_name TEXT,
  last_name TEXT,
  language_code TEXT,
  is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_telegram_users_telegram_id ON public.telegram_users(telegram_id);
CREATE INDEX idx_telegram_users_last_active ON public.telegram_users(last_active_at DESC);

CREATE TRIGGER trg_telegram_users_updated_at
  BEFORE UPDATE ON public.telegram_users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. Downloads
CREATE TABLE public.downloads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  telegram_user_id UUID REFERENCES public.telegram_users(id) ON DELETE SET NULL,
  source TEXT NOT NULL DEFAULT 'telegram_bot' CHECK (source IN ('telegram_bot', 'telegram_channel', 'admin_preview')),
  downloaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_downloads_document_id ON public.downloads(document_id);
CREATE INDEX idx_downloads_telegram_user_id ON public.downloads(telegram_user_id);
CREATE INDEX idx_downloads_downloaded_at ON public.downloads(downloaded_at DESC);

-- 10. Channel Posts
CREATE TABLE public.channel_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  channel_id TEXT NOT NULL,
  telegram_message_id BIGINT,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'failed', 'deleted')),
  caption TEXT,
  error_message TEXT,
  published_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_channel_posts_document_id ON public.channel_posts(document_id);
CREATE INDEX idx_channel_posts_status ON public.channel_posts(status);
CREATE INDEX idx_channel_posts_published_at ON public.channel_posts(published_at DESC);

-- 11. Bot Settings (singleton configuration row)
CREATE TABLE public.bot_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  setting_key TEXT NOT NULL UNIQUE DEFAULT 'default',
  channel_id TEXT,
  channel_username TEXT,
  auto_publish_on_document_publish BOOLEAN NOT NULL DEFAULT FALSE,
  welcome_message TEXT NOT NULL DEFAULT E'Welcome to Campus Library!\n\nFind college study materials, previous-year question papers, notes, assignments and syllabus.\n\nChoose an option below.',
  bot_mode TEXT NOT NULL DEFAULT 'polling' CHECK (bot_mode IN ('polling', 'webhook')),
  max_upload_size_mb INTEGER NOT NULL DEFAULT 25 CHECK (max_upload_size_mb > 0 AND max_upload_size_mb <= 50),
  updated_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_bot_settings_updated_at
  BEFORE UPDATE ON public.bot_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 12. Activity Logs
CREATE TABLE public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_type TEXT NOT NULL CHECK (actor_type IN ('admin', 'telegram_user', 'system')),
  admin_id UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  telegram_user_id UUID REFERENCES public.telegram_users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_activity_logs_actor_type ON public.activity_logs(actor_type);
CREATE INDEX idx_activity_logs_admin_id ON public.activity_logs(admin_id);
CREATE INDEX idx_activity_logs_telegram_user_id ON public.activity_logs(telegram_user_id);
CREATE INDEX idx_activity_logs_created_at ON public.activity_logs(created_at DESC);
