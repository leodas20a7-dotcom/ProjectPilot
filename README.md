# ProjectPilot

ProjectPilot is an AI-powered software engineering workspace that helps beginners and experienced developers plan, investigate, approve, execute, verify, and report software development tasks.

**Core Lifecycle:** `Understand → Investigate → Plan → Approve → Execute → Verify → Report`

## Tech Stack
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Lucide Icons
- **Backend & Auth:** Supabase (PostgreSQL, Row-Level Security, Auth, Edge Functions)
- **AI Orchestration:** Server-side Supabase Edge Function (`generate-prompt`) + OpenAI API (with deterministic local fallback in preview mode)
- **Hosting:** Vercel

## Quick Start
1. Install dependencies:
   ```bash
   npm install
   ```
2. Optional: copy `.env.example` to `.env` and add your Supabase project URL and anon key:
   ```bash
   cp .env.example .env
   ```
   *(If `.env` is not configured, you can use **Local Preview Mode** on the login screen.)*
3. Start the development server:
   ```bash
   npm run dev
   ```

## Verification Scripts
- `npm run lint` — Run `oxlint`
- `npx tsc --noEmit` — TypeScript type checking
- `node --test src/lib/*.test.ts` — Unit tests for prompt engine, workflow gates, and report generator
- `npm run build` — Production build (`tsc -b && vite build`)

## Documentation
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Backup & Recovery Plan](docs/BACKUP_AND_RECOVERY.md)
