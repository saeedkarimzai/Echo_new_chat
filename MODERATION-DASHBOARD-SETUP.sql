-- Echo moderation dashboard migration.
-- Prerequisites: run COMPLETE-SETUP.sql, CEO-SETUP.sql, and SAFETY-TOOLS-SETUP.sql first.
-- This grants report access only to users verified by private.yapper_is_ceo().
-- It does not expose private messages to moderators.

alter table public.user_reports enable row level security;
revoke all on public.user_reports from anon;
grant select on public.user_reports to authenticated;
revoke update on public.user_reports from authenticated;
grant update(status) on public.user_reports to authenticated;

drop policy if exists "echo admins review all user reports" on public.user_reports;
create policy "echo admins review all user reports" on public.user_reports
  for select to authenticated
  using (private.yapper_is_ceo());

drop policy if exists "echo admins update report status" on public.user_reports;
create policy "echo admins update report status" on public.user_reports
  for update to authenticated
  using (private.yapper_is_ceo())
  with check (private.yapper_is_ceo());

create table if not exists public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.user_reports(id) on delete cascade,
  admin_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (char_length(action) between 1 and 100),
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now()
);

create index if not exists moderation_actions_created_idx
  on public.moderation_actions(created_at desc);
create index if not exists moderation_actions_report_idx
  on public.moderation_actions(report_id, created_at desc);

alter table public.moderation_actions enable row level security;
revoke all on public.moderation_actions from anon, authenticated;
grant select, insert on public.moderation_actions to authenticated;

drop policy if exists "echo admins read moderation activity" on public.moderation_actions;
create policy "echo admins read moderation activity" on public.moderation_actions
  for select to authenticated
  using (private.yapper_is_ceo());

drop policy if exists "echo admins record moderation activity" on public.moderation_actions;
create policy "echo admins record moderation activity" on public.moderation_actions
  for insert to authenticated
  with check (
    private.yapper_is_ceo()
    and admin_id = (select auth.uid())
  );

comment on table public.moderation_actions is
  'Audit trail for admin review actions on Echo user reports.';
