-- ProjectPilot Phase 3 Migration: Prompt Templates, Generated Prompts, and Append-Only Prompt Versions

create table if not exists public.prompt_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  agent_target text not null default 'generic',
  template_structure jsonb not null default '{}'::jsonb,
  is_system boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.prompt_templates enable row level security;

create policy "Anyone authenticated can read system templates"
  on public.prompt_templates for select
  using (auth.role() = 'authenticated');

create policy "Authenticated users can manage custom prompt notes"
  on public.prompt_templates for all
  using (auth.role() = 'authenticated' and is_system = false)
  with check (auth.role() = 'authenticated' and is_system = false);

create table if not exists public.generated_prompts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  task_category text not null,
  target_agent text not null check (target_agent in ('antigravity', 'cursor', 'claude_code', 'codex', 'generic')),
  mode text not null check (mode in ('beginner', 'advanced')),
  risk_level text not null default 'low' check (risk_level in ('low', 'medium', 'high', 'critical')),
  current_version_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.generated_prompts enable row level security;

create policy "Users can manage own generated prompts"
  on public.generated_prompts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Append-only prompt_versions for auditability
create table if not exists public.prompt_versions (
  id uuid primary key default gen_random_uuid(),
  prompt_id uuid not null references public.generated_prompts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  version_number integer not null,
  sections jsonb not null,
  rendered_text text not null,
  change_summary text not null default 'Initial generation',
  created_at timestamptz not null default now(),
  unique (prompt_id, version_number)
);

alter table public.prompt_versions enable row level security;

create policy "Users can view own prompt versions"
  on public.prompt_versions for select
  using (auth.uid() = user_id);

create policy "Users can insert own prompt versions"
  on public.prompt_versions for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.generated_prompts gp
      where gp.id = prompt_id and gp.user_id = auth.uid()
    )
  );
