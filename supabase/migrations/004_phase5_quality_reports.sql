-- ProjectPilot Phase 5 Migration: Verification Results & Quality/Security Audit Records

create table if not exists public.verification_results (
  id uuid primary key default gen_random_uuid(),
  task_id uuid references public.tasks(id) on delete set null,
  project_id uuid references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  check_name text not null,
  category text not null default 'quality' check (category in ('quality', 'security')),
  expected_result text not null,
  actual_result text not null,
  status text not null check (status in ('pass', 'fail')),
  evidence text not null default '',
  remaining_issues text not null default '',
  verified_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.verification_results enable row level security;

create policy "Users can manage own verification results"
  on public.verification_results for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
