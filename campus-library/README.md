# Campus Library – College Study Materials Management System

A production-ready college study-material management platform featuring an Admin Web Dashboard, Telegram Student Bot (grammY), Telegram Public Channel auto-publishing, and a centralized Express + Supabase backend.

## Architecture

- **Frontend (`frontend/`)**: React + Vite + TypeScript + Tailwind CSS + Lucide React + Supabase Auth (deployed on Vercel)
- **Backend (`backend/`)**: Node.js + Express + TypeScript + grammY + Supabase Admin SDK (deployed on Render)
- **Database & Storage (`database/`)**: Supabase PostgreSQL migrations, Row Level Security policies, and Storage bucket setup
- **Documentation (`docs/`)**: Architecture notes, phase roadmap, and API/setup guides

## Local Setup

1. Configure Supabase project and run the SQL migrations in `database/migrations/` inside your Supabase SQL Editor.
2. Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env` and fill in your credentials.
3. Install dependencies from `campus-library/`:
   ```bash
   npm install
   ```
4. Run both servers:
   ```bash
   npm run dev
   ```

See [docs/architecture.md](docs/architecture.md) for full details.
