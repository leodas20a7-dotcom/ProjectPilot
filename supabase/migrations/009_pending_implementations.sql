-- ProjectPilot Pending Implementations Migration

create table if not exists public.pending_implementations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  heading text not null,
  description text not null default '',
  status text not null default 'pending' check (status in ('pending', 'need_review', 'done')),
  remarks text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.pending_implementations enable row level security;

create policy "Users can manage own pending implementations"
  on public.pending_implementations for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.pending_implementations to authenticated;
