# BoneRush AI (Production Runnable)

AI YouTube Shorts automation platform with real backend, DB, queues, render worker, and YouTube upload pipeline.

## Architecture
- **Web**: Next.js 15 dashboard (`apps/web`)
- **API**: Express + TypeScript (`apps/api`)
- **Worker**: BullMQ processors for render/upload/analytics (`apps/worker`)
- **DB**: PostgreSQL via Prisma
- **Queue**: Redis + BullMQ
- **Render**: FFmpeg

## Features Implemented
- JWT signup/login auth
- Google OAuth URL and callback routes for YouTube channel linking
- Multi-channel persistence with token refresh strategy
- Trend sync endpoint (niche-seeded fetch service scaffold)
- AI script generation endpoint (short-form templates)
- Render queue -> FFmpeg short generation
- Upload queue -> YouTube upload job
- Analytics sync queue + cron scheduling
- Retry settings + status/error persistence in DB

## Local Setup
1. Copy env:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start infra:
   ```bash
   docker compose up -d postgres redis
   ```
4. Run migrations and seed:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
5. Run all apps:
   ```bash
   npm run dev
   ```

## Replit Setup
1. Add all variables from `.env.example` into Replit Secrets.
2. Provision PostgreSQL + Redis (Replit DB/Upstash or external managed).
3. Install FFmpeg in repl environment or use Docker deployment target.
4. Run:
   ```bash
   npm install
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```

## API Endpoints
- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/youtube/oauth/url`
- `GET /api/youtube/oauth/callback?code=...`
- `POST /api/trends/sync`
- `GET /api/trends`
- `POST /api/scripts/generate`
- `POST /api/uploads/schedule`
- `POST /api/analytics/sync`
- `GET /api/analytics/overview`

## Production Notes
- Set strict `JWT_SECRET` and HTTPS redirect URI.
- Register exact OAuth redirect URI shown in dashboard settings.
- Run workers as a separate process.
- Mount persistent storage for `outputs/` artifacts.
