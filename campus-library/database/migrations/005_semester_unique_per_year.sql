-- 005_semester_unique_per_year.sql
-- Allows each academic year (e.g. 2024, 2025, 2026) to have its own set of semesters
-- (Semester 1, Semester 2, etc.) instead of enforcing a global unique semester_number.

ALTER TABLE public.semesters
  DROP CONSTRAINT IF EXISTS semesters_semester_number_key;

ALTER TABLE public.semesters
  DROP CONSTRAINT IF EXISTS uq_semesters_year_number;

ALTER TABLE public.semesters
  ADD CONSTRAINT uq_semesters_year_number UNIQUE (academic_year_id, semester_number);
