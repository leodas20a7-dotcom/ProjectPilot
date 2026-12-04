-- ProjectPilot Community Chat Upgrade: Topic Tags & Quoted Replies

alter table public.chat_messages
  add column if not exists tag text not null default 'general'
    check (tag in ('general', 'help', 'bug', 'prompt_tip', 'showcase'));

alter table public.chat_messages
  add column if not exists reply_to_id uuid references public.chat_messages(id) on delete set null;

alter table public.chat_messages
  add column if not exists reply_to_sender text;

alter table public.chat_messages
  add column if not exists reply_to_preview text;
