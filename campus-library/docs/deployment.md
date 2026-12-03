# Deploying Campus Library (Vercel + Render + Supabase)

## Can Vercel Host Everything?

- **Frontend (`frontend/`)**: **Yes — deploy on Vercel.** It is a static React + Vite SPA (`dist/`) and works natively on Vercel with [frontend/vercel.json](../frontend/vercel.json) handling client-side routing rewrites.
- **Backend (`backend/`)**: **Deploy on Render (not Vercel).** Vercel serverless functions have a 4.5 MB request body cap (blocking larger PDF uploads up to 50 MB) and cannot maintain a long-running Telegram bot process. Render hosts the persistent Express REST API, large multipart PDF uploads, and the `grammY` bot (in webhook or polling mode).

---

## Step 1: Deploy Backend on Render

1. Push `campus-library/` to a GitHub repository (`.gitignore` already excludes `.env`, `node_modules`, and `dist`).
2. In **Render Dashboard**, create a **New Web Service** (or Blueprint using [render.yaml](../render.yaml)):
   - **Root Directory**: `campus-library` (if `campus-library` is inside a parent folder in your repo; leave blank if `campus-library/` is the repo root).
   - **Build Command**: `npm install --include=dev && npm --workspace=backend run build`
   - **Start Command**: `npm --workspace=backend run start`
   - **Health Check Path**: `/api/health`
3. Set these **Environment Variables** in Render:
   - `NODE_ENV=production`
   - `CORS_ORIGIN=https://<your-vercel-domain>.vercel.app`
   - `JWT_SECRET=<64+ char random hex secret>`
   - `JWT_EXPIRES_IN=8h`
   - `SUPABASE_URL=https://vekcfkezkrbuturfwhha.supabase.co`
   - `SUPABASE_ANON_KEY=<your-publishable-key>`
   - `SUPABASE_SERVICE_ROLE_KEY=<your-secret-key>`
   - `SUPABASE_STORAGE_BUCKET=study-materials`
   - `TELEGRAM_BOT_TOKEN=<your-bot-token>`
   - `TELEGRAM_CHANNEL_ID=@campusnit`
   - `TELEGRAM_WEBHOOK_URL=https://<your-render-service>.onrender.com/api/telegram/webhook`
   - `TELEGRAM_WEBHOOK_SECRET=<random-secret-string>`
4. Deploy and verify `https://<your-render-service>.onrender.com/api/health` returns `200 healthy`.

> **Note on Telegram Webhook vs Polling:** Setting `TELEGRAM_WEBHOOK_URL` + `TELEGRAM_WEBHOOK_SECRET` in production switches `@CampusLibraryStudyBot` to webhook mode automatically on startup, allowing Render to wake up whenever a student messages the bot.

---

## Step 2: Deploy Frontend on Vercel

1. In **Vercel Dashboard**, click **Add New → Project** and import your repository.
2. Configure **Project Settings**:
   - **Framework Preset**: `Vite`
   - **Root Directory**: `frontend` (or `campus-library/frontend` if `campus-library` is a subfolder)
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Add **Environment Variable** in Vercel:
   - `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`
   - *(Do **NOT** add `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, or `TELEGRAM_BOT_TOKEN` to Vercel.)*
4. Deploy! Once Vercel assigns your production URL (`https://your-app.vercel.app`), ensure `CORS_ORIGIN` on Render matches that exact URL (no trailing slash).

---

## Pre-Production Security Checklist

Before going live for students:
- Rotate your **Telegram Bot Token** via `@BotFather` (`/revoke`), your **Supabase Secret Key**, and your **Admin Password** if any were shared in chat or development logs.
- Confirm `study-materials` bucket remains **Private** (`public = false`) in Supabase Storage.
