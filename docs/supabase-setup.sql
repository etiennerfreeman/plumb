-- Plumb sharing: run this once in your Supabase project (SQL Editor → New query → paste → Run).
-- It creates two tables that nobody can read or write directly, and a handful of functions that are the only
-- way in. A share link carries the project's public (anon) key, which can only:
--   • read one share by its id (ids are 22 random characters, so they can't be guessed or listed)
--   • read and add comments on that share, and chat on it
-- Publishing a new version, resolving or deleting comments, and stopping a share need the edit key that only
-- your copy of Plumb has (stored as a hash here).

create extension if not exists pgcrypto;

create table if not exists public.plumb_shares (
  id text primary key check (length(id) >= 16),
  edit_hash text not null,
  title text not null default '',
  data text not null,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.plumb_comments (
  id uuid primary key default gen_random_uuid(),
  share_id text not null references public.plumb_shares(id) on delete cascade,
  author text not null default '' check (length(author) <= 80),
  body text not null check (length(body) between 1 and 4000),
  anchor jsonb not null,
  label jsonb not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
-- a hash of the reviewer's private token, so they (and only they) can delete their own comments
alter table public.plumb_comments add column if not exists author_hash text;
create index if not exists plumb_comments_share on public.plumb_comments(share_id, created_at);
create table if not exists public.plumb_chat (
  id uuid primary key default gen_random_uuid(),
  share_id text not null references public.plumb_shares(id) on delete cascade,
  author text not null default '' check (length(author) <= 80),
  body text not null check (length(body) between 1 and 2000),
  owner boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists plumb_chat_share on public.plumb_chat(share_id, created_at);

-- no direct access: only the functions below (they run with the owner's rights)
alter table public.plumb_shares enable row level security;
alter table public.plumb_comments enable row level security;
alter table public.plumb_chat enable row level security;
revoke all on public.plumb_shares, public.plumb_comments, public.plumb_chat from anon, authenticated;

create or replace function public.plumb_key_ok(p_id text, p_key text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from plumb_shares where id = p_id and edit_hash = encode(digest(p_key, 'sha256'), 'hex'));
$$;

create or replace function public.plumb_publish(p_id text, p_key text, p_title text, p_data text) returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare v integer;
begin
  if length(p_key) < 24 then raise exception 'edit key too short'; end if;
  if length(p_data) > 20000000 then raise exception 'model too large to share (over 20 MB)'; end if;
  insert into plumb_shares (id, edit_hash, title, data) values (p_id, encode(digest(p_key, 'sha256'), 'hex'), coalesce(p_title, ''), p_data)
  on conflict (id) do update set title = excluded.title, data = excluded.data, version = plumb_shares.version + 1, updated_at = now()
    where plumb_shares.edit_hash = encode(digest(p_key, 'sha256'), 'hex')
  returning version into v;
  if v is null then raise exception 'wrong edit key for this share'; end if;
  return v;
end $$;

create or replace function public.plumb_get_share(p_id text) returns table (id text, title text, data text, version integer, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.title, s.data, s.version, s.updated_at from plumb_shares s where s.id = p_id;
$$;

create or replace function public.plumb_share_version(p_id text) returns integer
language sql stable security definer set search_path = public as $$
  select version from plumb_shares where id = p_id;
$$;

create or replace function public.plumb_unshare(p_id text, p_key text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not plumb_key_ok(p_id, p_key) then raise exception 'wrong edit key for this share'; end if;
  delete from plumb_shares where id = p_id;
end $$;

create or replace function public.plumb_comments(p_id text) returns setof public.plumb_comments
language sql stable security definer set search_path = public as $$
  select * from plumb_comments where share_id = p_id order by created_at;
$$;

drop function if exists public.plumb_add_comment(text, text, text, jsonb, jsonb);
create or replace function public.plumb_add_comment(p_id text, p_author text, p_body text, p_anchor jsonb, p_label jsonb, p_token text default null) returns public.plumb_comments
language plpgsql security definer set search_path = public, extensions as $$
declare c plumb_comments;
begin
  if not exists (select 1 from plumb_shares where id = p_id) then raise exception 'share not found'; end if;
  if (select count(*) from plumb_comments where share_id = p_id) >= 2000 then raise exception 'too many comments on this share'; end if;
  insert into plumb_comments (share_id, author, body, anchor, label, author_hash)
    values (p_id, left(coalesce(p_author, ''), 80), p_body, p_anchor, p_label, case when length(p_token) >= 16 then encode(digest(p_token, 'sha256'), 'hex') end) returning * into c;
  return c;
end $$;

-- a reviewer deletes a comment they wrote (proved by their private token)
create or replace function public.plumb_delete_own_comment(p_id text, p_comment uuid, p_token text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if coalesce(length(p_token), 0) < 16 then raise exception 'you can only delete your own comments'; end if;
  delete from plumb_comments where id = p_comment and share_id = p_id and author_hash = encode(digest(p_token, 'sha256'), 'hex');
  if not found then raise exception 'you can only delete your own comments'; end if;
end $$;

create or replace function public.plumb_resolve_comment(p_id text, p_key text, p_comment uuid, p_resolved boolean) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not plumb_key_ok(p_id, p_key) then raise exception 'wrong edit key for this share'; end if;
  update plumb_comments set resolved = p_resolved where id = p_comment and share_id = p_id;
end $$;

create or replace function public.plumb_delete_comment(p_id text, p_key text, p_comment uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not plumb_key_ok(p_id, p_key) then raise exception 'wrong edit key for this share'; end if;
  delete from plumb_comments where id = p_comment and share_id = p_id;
end $$;

-- chat: anyone with the link can read and write; a message counts as the designer's only with the edit key
create or replace function public.plumb_chat(p_id text) returns setof public.plumb_chat
language sql stable security definer set search_path = public as $$
  select * from (select * from plumb_chat where share_id = p_id order by created_at desc limit 300) c order by created_at;
$$;

create or replace function public.plumb_add_chat(p_id text, p_author text, p_body text, p_key text default null) returns public.plumb_chat
language plpgsql security definer set search_path = public, extensions as $$
declare c plumb_chat;
begin
  if not exists (select 1 from plumb_shares where id = p_id) then raise exception 'share not found'; end if;
  if (select count(*) from plumb_chat where share_id = p_id) >= 5000 then raise exception 'too many chat messages on this share'; end if;
  insert into plumb_chat (share_id, author, body, owner) values (p_id, left(coalesce(p_author, ''), 80), p_body, p_key is not null and plumb_key_ok(p_id, p_key)) returning * into c;
  return c;
end $$;

revoke all on function public.plumb_key_ok(text, text) from public, anon, authenticated;
grant execute on function public.plumb_publish(text, text, text, text), public.plumb_get_share(text), public.plumb_share_version(text),
  public.plumb_unshare(text, text), public.plumb_comments(text), public.plumb_add_comment(text, text, text, jsonb, jsonb, text), public.plumb_delete_own_comment(text, uuid, text),
  public.plumb_resolve_comment(text, text, uuid, boolean), public.plumb_delete_comment(text, text, uuid),
  public.plumb_chat(text), public.plumb_add_chat(text, text, text, text) to anon, authenticated;
