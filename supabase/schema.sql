-- 궁리공방 서버의 표와 규칙. Supabase의 SQL Editor에 통째로 붙여 넣고 Run (여러 번 해도 괜찮음)
-- 원칙: 각자 자기 자료만 읽고 쓸 수 있음. 관리자가 allowed 표에 넣은 이메일만 자료를 저장할 수 있음

-- ── 허락한 사람 목록 ── (Table Editor에서 줄을 더하거나, 맨 아래 예처럼 insert)
create table if not exists public.allowed (
  email text primary key check (email = lower(email)),      -- 소문자로 적기
  note text,                                                  -- 누구인지 메모 (안 적어도 됨)
  added_at timestamptz not null default now()
);
alter table public.allowed enable row level security;       -- 규칙이 없으니 앱에서는 아무도 못 봄 (관리 화면에서만)

-- 로그인한 사람이 허락된 사람인지
create or replace function public.is_allowed() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.allowed where email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke execute on function public.is_allowed() from public, anon;
grant execute on function public.is_allowed() to authenticated;

-- ── 내 자료 ── 앱의 ws:<이름>:<key> 하나가 한 줄. 사진(ws:_photo:)은 아직 안 올림
create table if not exists public.kv (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null,
  value jsonb,
  deleted boolean not null default false,                     -- 지운 것도 한동안 남겨서 다른 컴퓨터가 알 수 있게
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
create index if not exists kv_changed on public.kv (user_id, updated_at);
alter table public.kv enable row level security;
drop policy if exists "내 자료만" on public.kv;
create policy "내 자료만" on public.kv for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_allowed()))
  with check (user_id = (select auth.uid()) and (select public.is_allowed()));
revoke all on public.kv from anon;

-- 고친 때는 서버 시계로 (컴퓨터마다 시계가 달라도 순서가 맞게)
create or replace function public.kv_touch() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists kv_touch on public.kv;
create trigger kv_touch before insert or update on public.kv for each row execute function public.kv_touch();

-- ── 책 찾기 횟수 ── (한 사람이 하루에 너무 많이 쓰지 않게. 서버 함수만 씀)
create table if not exists public.usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  count int not null default 0,
  primary key (user_id, day)
);
alter table public.usage enable row level security;

create or replace function public.bump_usage(p_user uuid) returns int
language sql security definer set search_path = '' as $$
  insert into public.usage (user_id, day, count) values (p_user, current_date, 1)
  on conflict (user_id, day) do update set count = public.usage.count + 1
  returning count;
$$;
revoke execute on function public.bump_usage(uuid) from public, anon, authenticated;
grant execute on function public.bump_usage(uuid) to service_role;

-- ── 권한 ── (새 프로젝트는 새 표에 권한을 저절로 안 줌. 로그인한 사람은 kv만, 서버 함수(service_role)는 셋 다)
grant select, insert, update, delete on public.kv to authenticated;
grant select, insert, update, delete on public.kv, public.allowed, public.usage to service_role;

-- ── 허락할 사람 넣기 (예) ── 이메일을 바꾸고 이 줄의 맨 앞 -- 를 지운 뒤 Run
-- insert into public.allowed (email, note) values ('my.email@gmail.com', '나') on conflict do nothing;

-- ── 사진 보관함 (2026-12-15) ──────────────────────────────
-- photos 통: 공개 안 함. 한 장 최대 300KB, WebP·JPEG만 (앱이 보통 30~80KB로 줄여서 올림)
-- 자리는 photos/<계정 id>/<이름>. 허락된 사람이 자기 폴더에만 넣고·보고·지울 수 있음
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 307200, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 307200, allowed_mime_types = array['image/webp', 'image/jpeg'];

drop policy if exists "photos: my folder" on storage.objects;
create policy "photos: my folder" on storage.objects for all to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_allowed()))
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_allowed()));
