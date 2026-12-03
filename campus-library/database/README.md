# Database Migrations (Supabase PostgreSQL)

Run the SQL files in `database/migrations/` in numeric order inside your Supabase project's **SQL Editor** (or via Supabase CLI):

1. `001_initial_schema.sql` — Creates all core tables (`admins`, `departments`, `academic_years`, `semesters`, `subjects`, `document_categories`, `documents`, `telegram_users`, `downloads`, `channel_posts`, `bot_settings`, `activity_logs`), UUID primary keys, foreign keys, indexes, and `updated_at` triggers.
2. `002_row_level_security.sql` — Enables Row Level Security (RLS) across every table and restricts access to active admins verified via `auth.uid()` (while the backend server uses the service role key).
3. `003_storage_and_seed.sql` — Provisions the private `study-materials` Supabase Storage bucket restricted to `application/pdf` (up to 50 MB), adds storage policies, and seeds the 7 document categories and default `bot_settings` row.
4. `004_service_role_grants.sql` — Grants `service_role` full privileges on all `public` tables, sequences, and functions (and sets default privileges for future migrations) so the backend API can operate cleanly.
5. `005_semester_unique_per_year.sql` — Scopes semester uniqueness to `(academic_year_id, semester_number)` so every academic year can have its own Semester 1, Semester 2, etc.
6. `006_student_messages.sql` — Creates `student_messages` table with RLS and service_role grants for the Admin Message Box and student Telegram requests/replies.

## Creating Your First Admin User

1. In the Supabase Dashboard, go to **Authentication → Users** and create an admin user with email and password.
2. Copy the user's `UID` from `auth.users` and insert a corresponding active record into `public.admins`:

```sql
INSERT INTO public.admins (auth_user_id, email, full_name, role, is_active)
VALUES (
  '<AUTH_USER_UUID>',
  'admin@college.edu',
  'Library Administrator',
  'super_admin',
  TRUE
);
```
