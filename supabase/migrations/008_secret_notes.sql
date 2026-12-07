-- ProjectPilot Secret Notes Migration: Folders, Notes, and Vault Password Hash

alter table public.profiles
  add column if not exists notes_pin_hash text;

create table if not exists public.note_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

alter table public.note_folders enable row level security;

create policy "Users can manage own note folders"
  on public.note_folders for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.user_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  folder_id uuid references public.note_folders(id) on delete set null,
  title text not null,
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_notes enable row level security;

create policy "Users can manage own notes"
  on public.user_notes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.note_folders, public.user_notes to authenticated;
