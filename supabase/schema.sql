-- 사내 소통 게시판: Supabase SQL Editor에 전체를 붙여넣고 한 번 실행하세요.
-- 중간에 오류가 나면 아무것도 적용되지 않습니다.
begin;

-- ───────────── 테이블 ─────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (nickname = btrim(nickname) and char_length(nickname) between 2 and 20),
  avatar_path text,
  role text not null default 'member' check (role in ('member', 'admin')),
  is_blocked boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index profiles_nickname_key on public.profiles (lower(nickname));

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  category text not null check (category in ('notice', 'daily', 'file', 'question')),
  body text not null default '' check (char_length(body) <= 5000),
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index posts_feed_idx on public.posts (created_at desc, id desc);
create index posts_author_idx on public.posts (author_id);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  path text not null unique,
  name text not null check (char_length(name) between 1 and 255),
  size bigint not null check (size >= 0),
  kind text not null check (kind in ('image', 'video', 'file')),
  position int not null default 0
);
create index attachments_post_idx on public.attachments (post_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  parent_id uuid,
  body text not null check (char_length(body) <= 1000),
  is_deleted boolean not null default false,
  created_at timestamptz not null default now(),
  check (is_deleted or btrim(body) <> ''),
  unique (id, post_id),
  -- 답글은 같은 게시물의 댓글에만 달 수 있습니다.
  foreign key (parent_id, post_id) references public.comments (id, post_id) on delete cascade
);
create index comments_post_idx on public.comments (post_id, created_at);
create index comments_parent_idx on public.comments (parent_id);

create table public.likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('like', 'comment', 'reply')),
  post_id uuid not null references public.posts (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- ───────────── 권한 확인 함수 (API로 노출되지 않는 스키마) ─────────────
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create function private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not is_blocked);
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not is_blocked and role = 'admin');
$$;

revoke execute on function private.is_active(), private.is_admin() from public;
grant execute on function private.is_active(), private.is_admin() to authenticated;

-- ───────────── 자동 처리 (트리거) ─────────────
-- 가입하면 프로필 생성. 맨 처음 가입한 사람이 관리자가 됩니다.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(72001);
  insert into public.profiles (id, nickname, role)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nickname'), ''), '사용자' || left(new.id::text, 8)),
    case when exists (select 1 from public.profiles) then 'member' else 'admin' end
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.mark_edited() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.edited_at := now();
  return new;
end $$;
create trigger posts_edited before update of body, category on public.posts
  for each row execute function private.mark_edited();

create function private.notify_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  post_author uuid;
  parent_author uuid;
begin
  select author_id into post_author from public.posts where id = new.post_id;
  select author_id into parent_author from public.comments where id = new.parent_id;
  if parent_author is not null and parent_author <> new.author_id then
    insert into public.notifications (user_id, actor_id, type, post_id, comment_id)
    values (parent_author, new.author_id, 'reply', new.post_id, new.id);
  end if;
  if post_author <> new.author_id and post_author is distinct from parent_author then
    insert into public.notifications (user_id, actor_id, type, post_id, comment_id)
    values (post_author, new.author_id, 'comment', new.post_id, new.id);
  end if;
  return null;
end $$;
create trigger comments_notify after insert on public.comments
  for each row execute function private.notify_comment();

create function private.notify_like() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.notifications
    where type = 'like' and post_id = old.post_id and actor_id = old.user_id;
  else
    insert into public.notifications (user_id, actor_id, type, post_id)
    select author_id, new.user_id, 'like', id from public.posts
    where id = new.post_id and author_id <> new.user_id;
  end if;
  return null;
end $$;
create trigger likes_notify after insert or delete on public.likes
  for each row execute function private.notify_like();

-- ───────────── 행 단위 보안 (RLS) ─────────────
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.attachments enable row level security;
alter table public.comments enable row level security;
alter table public.likes enable row level security;
alter table public.notifications enable row level security;

create policy "프로필 보기" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_active()));
create policy "내 프로필 수정" on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select private.is_active()))
  with check (id = (select auth.uid())
    and (avatar_path is null or avatar_path like (select auth.uid())::text || '/%'));

create policy "글 보기" on public.posts for select to authenticated
  using ((select private.is_active()));
create policy "내 글 수정" on public.posts for update to authenticated
  using (author_id = (select auth.uid()) and (select private.is_active()))
  with check (author_id = (select auth.uid())
    and (category <> 'notice' or (select private.is_admin())));
create policy "내 글 또는 관리자 삭제" on public.posts for delete to authenticated
  using ((author_id = (select auth.uid()) and (select private.is_active())) or (select private.is_admin()));

create policy "첨부 보기" on public.attachments for select to authenticated
  using ((select private.is_active()));

create policy "댓글 보기" on public.comments for select to authenticated
  using ((select private.is_active()));
create policy "댓글 쓰기" on public.comments for insert to authenticated
  with check (author_id = (select auth.uid()) and (select private.is_active()));

create policy "좋아요 보기" on public.likes for select to authenticated
  using ((select private.is_active()));
create policy "좋아요 누르기" on public.likes for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_active()));
create policy "좋아요 취소" on public.likes for delete to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active()));

create policy "내 알림 보기" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active()));
create policy "내 알림 읽음 처리" on public.notifications for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active()))
  with check (user_id = (select auth.uid()));

-- 필요한 권한만 열어 둡니다. 역할, 차단, 상단 고정은 아래 함수로만 바꿀 수 있습니다.
revoke all on public.profiles, public.posts, public.attachments,
  public.comments, public.likes, public.notifications from anon, authenticated;
grant select on public.profiles, public.posts, public.attachments,
  public.comments, public.likes, public.notifications to authenticated;
grant update (nickname, avatar_path) on public.profiles to authenticated;
grant update (body, category), delete on public.posts to authenticated;
grant insert (post_id, parent_id, body) on public.comments to authenticated;
grant insert (post_id), delete on public.likes to authenticated;
grant update (is_read) on public.notifications to authenticated;

-- ───────────── 앱에서 호출하는 함수 ─────────────
create function public.nickname_available(p_nickname text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where lower(nickname) = lower(btrim(p_nickname)));
$$;

-- 글과 첨부를 한꺼번에 저장합니다.
create function public.create_post(p_category text, p_body text, p_files jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  if not private.is_active() then raise exception 'not_allowed'; end if;
  if p_category = 'notice' and not private.is_admin() then raise exception 'not_allowed'; end if;
  if jsonb_array_length(p_files) > 10 then raise exception 'too_many_files'; end if;
  if btrim(p_body) = '' and jsonb_array_length(p_files) = 0 then raise exception 'empty_post'; end if;
  if exists (select 1 from jsonb_array_elements(p_files) f
             where coalesce(f ->> 'path', '') not like auth.uid()::text || '/%') then
    raise exception 'not_allowed';
  end if;

  insert into public.posts (author_id, category, body)
  values (auth.uid(), p_category, btrim(p_body)) returning id into new_id;

  insert into public.attachments (post_id, path, name, size, kind, position)
  select new_id, f ->> 'path', f ->> 'name', (f ->> 'size')::bigint, f ->> 'kind', n::int
  from jsonb_array_elements(p_files) with ordinality as t (f, n);
  return new_id;
end $$;

-- 피드와 검색: 글 내용, 닉네임, 파일 이름에서 찾습니다.
create function public.feed(
  p_category text default null,
  p_query text default null,
  p_author uuid default null,
  p_pinned boolean default null,
  p_before timestamptz default null,
  p_before_id uuid default null,
  p_limit int default 10
) returns setof public.posts
language sql stable set search_path = '' as $$
  select p.* from public.posts p
  where (p_category is null or p.category = p_category)
    and (p_author is null or p.author_id = p_author)
    and (p_pinned is null or p.is_pinned = p_pinned)
    and (p_before is null or (p.created_at, p.id) < (p_before, p_before_id))
    and (p_query is null
      or strpos(lower(p.body), lower(p_query)) > 0
      or exists (select 1 from public.profiles a
                 where a.id = p.author_id and strpos(lower(a.nickname), lower(p_query)) > 0)
      or exists (select 1 from public.attachments f
                 where f.post_id = p.id and strpos(lower(f.name), lower(p_query)) > 0))
  order by p.created_at desc, p.id desc
  limit least(p_limit, 50);
$$;

-- 답글이 있는 댓글은 "삭제된 댓글"로 남기고, 없으면 완전히 지웁니다.
create function public.delete_comment(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.comments where id = p_id
      and ((author_id = auth.uid() and private.is_active()) or private.is_admin())) then
    raise exception 'not_allowed';
  end if;
  if exists (select 1 from public.comments where parent_id = p_id) then
    update public.comments set body = '', is_deleted = true where id = p_id;
  else
    delete from public.comments where id = p_id;
  end if;
end $$;

create function public.set_pinned(p_id uuid, p_value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_allowed'; end if;
  update public.posts set is_pinned = p_value where id = p_id;
end $$;

create function public.set_blocked(p_id uuid, p_value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_allowed'; end if;
  update public.profiles set is_blocked = p_value where id = p_id and role <> 'admin';
  if not found then raise exception 'not_allowed'; end if;
end $$;

revoke execute on function
  public.nickname_available(text),
  public.create_post(text, text, jsonb),
  public.feed(text, text, uuid, boolean, timestamptz, uuid, int),
  public.delete_comment(uuid),
  public.set_pinned(uuid, boolean),
  public.set_blocked(uuid, boolean)
from public, anon, authenticated;
grant execute on function
  public.nickname_available(text),
  public.create_post(text, text, jsonb),
  public.feed(text, text, uuid, boolean, timestamptz, uuid, int),
  public.delete_comment(uuid),
  public.set_pinned(uuid, boolean),
  public.set_blocked(uuid, boolean)
to authenticated;
grant execute on function public.nickname_available(text) to anon;

-- ───────────── 파일 저장소 (비공개, 파일당 50MB) ─────────────
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', false, 52428800);

create policy "media 보기" on storage.objects for select to authenticated
  using (bucket_id = 'media' and (select private.is_active()));
create policy "media 올리기" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'media'
    and (select private.is_active())
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and lower(storage.extension(name)) in (
      'jpg','jpeg','png','gif','webp','mp4','mov','webm',
      'pdf','hwp','hwpx','doc','docx','xls','xlsx','ppt','pptx','txt','csv','zip')
  );
create policy "media 삭제" on storage.objects for delete to authenticated
  using (
    bucket_id = 'media'
    and (((storage.foldername(name))[1] = (select auth.uid())::text and (select private.is_active()))
      or (select private.is_admin()))
  );

-- ───────────── 실시간 알림 ─────────────
alter publication supabase_realtime add table public.notifications;

commit;
