# Backup & Recovery Plan

## 1. Database Backups (Supabase PostgreSQL)
- Enable automated daily backups (and Point-in-Time Recovery for production workloads) in Supabase Project Settings.
- Export manual schema + data snapshots before applying any destructive migration:
  ```bash
  supabase db dump -f backup-schema.sql
  ```

## 2. Migration Discipline
- All schema changes must be committed as numbered SQL files in `supabase/migrations/`.
- Never edit production tables manually without a corresponding migration file.
- Append-only audit tables (`prompt_versions`, `approvals`, `activity_logs`) must not have `UPDATE` or `DELETE` policies.

## 3. Incident & Rollback Procedure
1. **Frontend Regression:** Roll back to the previous known-good deployment in Vercel Deployments.
2. **Edge Function Issue:** Re-deploy the prior version of `generate-prompt` or rotate `OPENAI_API_KEY` via `supabase secrets set`.
3. **Database Incident:** Restore from the latest Supabase PITR timestamp or daily backup, then re-verify RLS policies across all 14 tables.
