-- Echo user safety tools: blocks and abuse reports.
-- Run this migration in Supabase SQL Editor after COMPLETE-SETUP.sql.
-- MODERATION-DASHBOARD-SETUP.sql adds a separate initial CEO review queue after this migration.

create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_no_self check (blocker_id <> blocked_id)
);

create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_user_id uuid references auth.users(id) on delete set null,
  category text not null check (category in ('harassment','spam','threats','impersonation','inappropriate_content','other')),
  details text not null default '' check (char_length(details) <= 2000),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now(),
  constraint user_reports_not_self check (reported_user_id is null or reported_user_id <> reporter_id)
);

create index if not exists user_blocks_blocked_idx on public.user_blocks(blocked_id);
create index if not exists user_reports_status_created_idx on public.user_reports(status, created_at desc);
create index if not exists user_reports_reporter_idx on public.user_reports(reporter_id, created_at desc);

alter table public.user_blocks enable row level security;
alter table public.user_reports enable row level security;

grant select, insert, delete on public.user_blocks to authenticated;
grant select, insert on public.user_reports to authenticated;

drop policy if exists "users read their own blocks" on public.user_blocks;
create policy "users read their own blocks" on public.user_blocks
  for select to authenticated using (blocker_id = (select auth.uid()));

drop policy if exists "users create their own blocks" on public.user_blocks;
create policy "users create their own blocks" on public.user_blocks
  for insert to authenticated with check (
    blocker_id = (select auth.uid()) and blocked_id <> (select auth.uid())
  );

drop policy if exists "users remove their own blocks" on public.user_blocks;
create policy "users remove their own blocks" on public.user_blocks
  for delete to authenticated using (blocker_id = (select auth.uid()));

drop policy if exists "users submit their own reports" on public.user_reports;
create policy "users submit their own reports" on public.user_reports
  for insert to authenticated with check (
    reporter_id = (select auth.uid())
    and (reported_user_id is null or reported_user_id <> (select auth.uid()))
  );

drop policy if exists "users read their own reports" on public.user_reports;
create policy "users read their own reports" on public.user_reports
  for select to authenticated using (reporter_id = (select auth.uid()));

create or replace function private.echo_users_blocked(p_user_a uuid, p_user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  -- This helper is callable by authenticated clients through RLS. Never let a
  -- caller probe block relationships between two unrelated accounts.
  select
    (p_user_a = (select auth.uid()) or p_user_b = (select auth.uid()))
    and exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = p_user_a and b.blocked_id = p_user_b)
         or (b.blocker_id = p_user_b and b.blocked_id = p_user_a)
    );
$function$;

revoke all on function private.echo_users_blocked(uuid, uuid) from public, anon, authenticated;
grant execute on function private.echo_users_blocked(uuid, uuid) to authenticated;

-- A block immediately prevents both participants from reading or sending DMs.
drop policy if exists "friends read direct messages" on public.direct_messages;
create policy "friends read direct messages" on public.direct_messages
  for select to authenticated using (
    (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()))
    and private.yapper_are_friends(sender_id, recipient_id)
    and not private.echo_users_blocked(sender_id, recipient_id)
  );

drop policy if exists "friends send direct messages" on public.direct_messages;
create policy "friends send direct messages" on public.direct_messages
  for insert to authenticated with check (
    sender_id = (select auth.uid())
    and private.yapper_are_friends(sender_id, recipient_id)
    and not private.echo_users_blocked(sender_id, recipient_id)
  );
