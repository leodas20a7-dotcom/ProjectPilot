-- ProjectPilot Phase 4 Migration: Tasks, Stages, Agent Responses, Immutable Approvals, and Issues

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  objective text not null,
  template_type text not null check (template_type in (
    'new_project_planning',
    'existing_project_audit',
    'feature_development',
    'issue_investigation_fixing',
    'final_verification'
  )),
  risk_level text not null default 'medium' check (risk_level in ('low', 'medium', 'high', 'critical')),
  current_stage text not null default 'request_submitted',
  status text not null default 'active' check (status in ('active', 'paused', 'completed', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.tasks enable row level security;

create policy "Users can manage own tasks"
  on public.tasks for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.task_stages (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  stage_key text not null,
  stage_label text not null,
  stage_order integer not null,
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'awaiting_approval', 'completed', 'failed')),
  started_at timestamptz,
  completed_at timestamptz
);

alter table public.task_stages enable row level security;

create policy "Users can manage own task stages"
  on public.task_stages for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.agent_responses (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  stage_id uuid references public.task_stages(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  raw_output text not null,
  evidence_notes text not null default '',
  created_at timestamptz not null default now()
);

alter table public.agent_responses enable row level security;

create policy "Users can manage own agent responses"
  on public.agent_responses for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Immutable append-only approvals
create table if not exists public.approvals (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  stage_id uuid references public.task_stages(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  decision text not null check (decision in ('approved', 'rejected')),
  risk_level text not null check (risk_level in ('low', 'medium', 'high', 'critical')),
  rationale text not null default '',
  created_at timestamptz not null default now()
);

alter table public.approvals enable row level security;

create policy "Users can view own approvals"
  on public.approvals for select
  using (auth.uid() = user_id);

create policy "Users can insert own approvals"
  on public.approvals for insert
  with check (auth.uid() = user_id);

create table if not exists public.issues (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null,
  category text not null check (category in (
    'bug', 'ui', 'api', 'database', 'auth', 'security', 'performance', 'deployment', 'integration'
  )),
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high', 'critical')),
  error_logs text not null default '',
  code_snippets text not null default '',
  root_cause text not null default '',
  hypotheses jsonb not null default '[]'::jsonb,
  status text not null default 'open' check (status in (
    'open', 'investigating', 'awaiting_approval', 'fixing', 'verifying', 'closed'
  )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.issues enable row level security;

create policy "Users can manage own issues"
  on public.issues for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
