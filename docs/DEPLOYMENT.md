# ProjectPilot Deployment Guide

## 1. Supabase Setup
1. Create a new Supabase project.
2. Run the SQL migrations in `supabase/migrations/` in exact order via the Supabase SQL Editor or `supabase db push`:
   - `001_phase2_auth_projects.sql`
   - `002_phase3_prompt_studio.sql`
   - `003_phase4_workflows_issues.sql`
   - `004_phase5_quality_reports.sql`
3. Verify that Row-Level Security (RLS) is enabled on all 14 tables.

## 2. Deploy the AI Edge Function
Keep `OPENAI_API_KEY` strictly on the server—never expose it in frontend `VITE_*` variables.

```bash
supabase secrets set OPENAI_API_KEY=sk-your-key-here
supabase functions deploy generate-prompt
```

## 3. Vercel Frontend Deployment
1. Connect your repository to Vercel.
2. Configure **Build Command**: `npm run build` and **Output Directory**: `dist`.
3. Add Environment Variables in Vercel:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. `vercel.json` handles SPA client-side routing rewrites to `/index.html`.
