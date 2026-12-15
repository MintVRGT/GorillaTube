-- GorillaTube moderation and administrator migration
-- Run in Supabase SQL Editor as project owner.
-- To grant an admin, insert their auth user UUID into public.admin_users using the SQL editor.

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('admin','moderator')),
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
grant select on public.admin_users to authenticated;
drop policy if exists "Admins can read own admin record" on public.admin_users;
create policy "Admins can read own admin record"
  on public.admin_users for select to authenticated
  using (user_id = auth.uid());

create or replace function public.gorillatube_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users a
    where a.user_id = (select auth.uid())
  );
$$;
revoke all on function public.gorillatube_is_admin() from public;
grant execute on function public.gorillatube_is_admin() to authenticated;

-- Comments can be pinned by admins/moderators.
alter table public.comments
  add column if not exists is_pinned boolean not null default false;

-- Reports are submitted by signed-in users and reviewed by admins.
create table if not exists public.video_reports (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (char_length(reason) between 2 and 500),
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  reviewed_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists video_reports_status_created_idx
  on public.video_reports(status, created_at desc);
create index if not exists video_reports_video_id_idx
  on public.video_reports(video_id);

alter table public.video_reports enable row level security;
grant select, insert, update on public.video_reports to authenticated;
drop policy if exists "Signed-in users can submit reports" on public.video_reports;
create policy "Signed-in users can submit reports"
  on public.video_reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));
drop policy if exists "Admins can read reports" on public.video_reports;
create policy "Admins can read reports"
  on public.video_reports for select to authenticated
  using (public.gorillatube_is_admin());
drop policy if exists "Admins can update reports" on public.video_reports;
create policy "Admins can update reports"
  on public.video_reports for update to authenticated
  using (public.gorillatube_is_admin())
  with check (public.gorillatube_is_admin());

-- Explicit restrictive gates keep broad pre-existing policies from granting
-- moderation powers to ordinary users. Owners may still manage their own content.
drop policy if exists "Moderation gate videos delete" on public.videos;
create policy "Moderation gate videos delete"
  on public.videos as restrictive for delete to authenticated
  using (public.gorillatube_is_admin() or user_id = (select auth.uid()));
drop policy if exists "Admins may delete any video" on public.videos;
create policy "Admins may delete any video"
  on public.videos for delete to authenticated
  using (public.gorillatube_is_admin());

drop policy if exists "Moderation gate comments update" on public.comments;
create policy "Moderation gate comments update"
  on public.comments as restrictive for update to authenticated
  using (public.gorillatube_is_admin())
  with check (public.gorillatube_is_admin());
drop policy if exists "Admins may update comments" on public.comments;
create policy "Admins may update comments"
  on public.comments for update to authenticated
  using (public.gorillatube_is_admin())
  with check (public.gorillatube_is_admin());

drop policy if exists "Moderation gate comments delete" on public.comments;
create policy "Moderation gate comments delete"
  on public.comments as restrictive for delete to authenticated
  using (public.gorillatube_is_admin() or user_id = (select auth.uid()));
drop policy if exists "Admins may delete any comment" on public.comments;
create policy "Admins may delete any comment"
  on public.comments for delete to authenticated
  using (public.gorillatube_is_admin());

drop policy if exists "Moderation gate report select" on public.video_reports;
create policy "Moderation gate report select"
  on public.video_reports as restrictive for select to authenticated
  using (public.gorillatube_is_admin());
drop policy if exists "Moderation gate report update" on public.video_reports;
create policy "Moderation gate report update"
  on public.video_reports as restrictive for update to authenticated
  using (public.gorillatube_is_admin())
  with check (public.gorillatube_is_admin());

-- IMPORTANT:
-- Add admin accounts from SQL Editor, never from the public website:
-- insert into public.admin_users (user_id, role)
-- values ('AUTH-USER-UUID-HERE', 'admin');
--
-- This keeps privilege assignment out of browser code. Never expose the
-- Supabase service-role key in index.html.
