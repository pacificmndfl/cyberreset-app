create extension if not exists pgcrypto;

create table if not exists public.session_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  participant_name text,
  module_id text,
  event_type text not null,
  stress_pre int,
  focus_pre int,
  stress_post int,
  focus_post int,
  notes text,
  duration_seconds int,
  source text,
  campaign text,
  event_name text,
  employer text,
  kit_id text,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_session_events_event_type on public.session_events(event_type);
create index if not exists idx_session_events_module_id on public.session_events(module_id);
create index if not exists idx_session_events_created_at on public.session_events(created_at desc);
create index if not exists idx_session_events_source on public.session_events(source);
create index if not exists idx_session_events_event_name on public.session_events(event_name);

alter table public.session_events enable row level security;

create policy "allow anon inserts"
on public.session_events
for insert
to anon, authenticated
with check (true);

create policy "allow authenticated reads"
on public.session_events
for select
to authenticated
using (true);
