-- Run once in Supabase: SQL Editor > New query > paste > Run.
create table if not exists public.planner_docs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  path text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, path)
);

alter table public.planner_docs enable row level security;

drop policy if exists "own rows only" on public.planner_docs;
create policy "own rows only" on public.planner_docs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.planner_docs from anon;
grant select, insert, update, delete on public.planner_docs to authenticated;
