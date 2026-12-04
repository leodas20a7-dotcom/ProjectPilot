-- ProjectPilot Community Chat Migration: Shared Group Chat for All Authenticated Users

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sender_name text not null,
  message text not null check (char_length(trim(message)) > 0 and char_length(message) <= 2000),
  created_at timestamptz not null default now()
);

alter table public.chat_messages enable row level security;

create policy "Authenticated users can read group chat"
  on public.chat_messages for select
  using (auth.role() = 'authenticated');

create policy "Authenticated users can post own messages"
  on public.chat_messages for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own chat messages"
  on public.chat_messages for delete
  using (auth.uid() = user_id);

alter publication supabase_realtime add table public.chat_messages;
