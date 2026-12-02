# Campus Library Architecture & Development Roadmap

## Overview

Campus Library connects four components through a centralized Supabase + Express backend:

1. **Admin Website** (`frontend/`) — React + Vite + TypeScript + Tailwind CSS
2. **Backend REST API & Bot Host** (`backend/`) — Node.js + Express + TypeScript + grammY
3. **Database & Storage** (`database/`) — Supabase PostgreSQL + Supabase Storage + Supabase Auth
4. **Telegram Integration** — Student bot + public channel publishing (Phase 3 & 4)

## Security Model

- The frontend uses **only** the public `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to authenticate admins via Supabase Auth (`signInWithPassword`).
- The backend verifies Supabase JWTs on protected `/api/admin/*` routes and confirms the user exists and is active in the `admins` table using the `SUPABASE_SERVICE_ROLE_KEY`.
- `SUPABASE_SERVICE_ROLE_KEY` and `TELEGRAM_BOT_TOKEN` exist strictly in `backend/.env` and are never exposed to the browser.
- Row Level Security (RLS) is enabled across all PostgreSQL tables.

## Development Phases

- **Phase 1 (Current)**: Monorepo setup, TypeScript configuration, dependencies, `.env.example` files, Supabase connection, initial PostgreSQL migrations + RLS, health-check API, real Admin Login page, and responsive Admin Dashboard layout.
- **Phase 2**: Academic taxonomy CRUD (Departments, Academic Years, Semesters, Subjects, Document Categories) + PDF Upload (single & multi-file) to Supabase Storage + Document Management (edit, replace PDF, publish/unpublish, delete, search/filter).
- **Phase 3**: grammY Telegram Bot (`/start`, `/help`, `/search`, `/latest`, `/departments`, inline keyboard navigation flow, pagination, `file_id` caching, and deterministic natural-language search parser).
- **Phase 4**: Telegram Public Channel auto-publishing, duplicate prevention, re-publish controls, Telegram Channel Management page, Student Activity logs, Download Statistics charts, and Settings page.
- **Phase 5**: Production hardening, webhook validation (for Render deployment), rate limiting, E2E verification, and Vercel/Render deployment configs.
