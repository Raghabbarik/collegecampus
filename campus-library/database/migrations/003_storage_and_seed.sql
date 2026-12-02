-- 003_storage_and_seed.sql
-- Creates the private Supabase Storage bucket for study-materials PDFs
-- and seeds default document categories and bot_settings row.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'study-materials',
  'study-materials',
  FALSE,
  52428800, -- 50 MB max
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS policies for active admins (backend service role also bypasses these)
DROP POLICY IF EXISTS "Active admins can read study materials" ON storage.objects;
CREATE POLICY "Active admins can read study materials"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'study-materials' AND public.is_active_admin());

DROP POLICY IF EXISTS "Active admins can upload study materials" ON storage.objects;
CREATE POLICY "Active admins can upload study materials"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'study-materials' AND public.is_active_admin());

DROP POLICY IF EXISTS "Active admins can update study materials" ON storage.objects;
CREATE POLICY "Active admins can update study materials"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'study-materials' AND public.is_active_admin());

DROP POLICY IF EXISTS "Active admins can delete study materials" ON storage.objects;
CREATE POLICY "Active admins can delete study materials"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'study-materials' AND public.is_active_admin());

-- Seed required document categories
INSERT INTO public.document_categories (name, slug, description, sort_order)
VALUES
  ('Previous Year Questions', 'previous-year-questions', 'University and college examination question papers from prior years', 1),
  ('Notes', 'notes', 'Lecture notes, unit summaries, and reference handouts', 2),
  ('Assignments', 'assignments', 'Course assignments, problem sets, and tutorial sheets', 3),
  ('Lab Manuals', 'lab-manuals', 'Practical lab manuals, experiment guides, and observation formats', 4),
  ('Syllabus', 'syllabus', 'Official course syllabi and curriculum structures', 5),
  ('Important Questions', 'important-questions', 'Topic-wise important questions and exam preparation banks', 6),
  ('Other Materials', 'other-materials', 'Additional academic guides, project templates, and reference PDFs', 7)
ON CONFLICT (slug) DO NOTHING;

-- Seed default bot_settings row
INSERT INTO public.bot_settings (setting_key)
VALUES ('default')
ON CONFLICT (setting_key) DO NOTHING;
