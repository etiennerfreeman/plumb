-- Run against a scratch Postgres made to look like Supabase (roles anon/authenticated, pgcrypto in "extensions").
\set ON_ERROR_STOP on
\pset format unaligned
\pset tuples_only on
\set QUIET on
-- publishing creates a share and returns version 1; publishing again with the same key bumps it
set role anon;
select 'publish1=' || plumb_publish('abcdefghijklmnopqrstuv', 'k_0123456789abcdefghijklmn', 'Deck', '{"a":1}');
select 'publish2=' || plumb_publish('abcdefghijklmnopqrstuv', 'k_0123456789abcdefghijklmn', 'Deck', '{"a":2}');
select 'get=' || title || ':' || data || ':' || version from plumb_get_share('abcdefghijklmnopqrstuv');
select 'version=' || plumb_share_version('abcdefghijklmnopqrstuv');
-- a wrong key can't overwrite it
do $$ begin perform plumb_publish('abcdefghijklmnopqrstuv', 'wrong_key_wrong_key_wrong_key', 'X', 'evil'); raise exception 'should have failed'; exception when others then if sqlerrm not like '%wrong edit key%' then raise; end if; end $$;
select 'still=' || data from plumb_get_share('abcdefghijklmnopqrstuv');
-- tables can't be read or written directly
do $$ begin perform * from plumb_shares; raise exception 'direct read allowed'; exception when insufficient_privilege then null; end $$;
do $$ begin insert into plumb_comments(share_id, body, anchor, label) values ('abcdefghijklmnopqrstuv', 'x', '{}', '{}'); raise exception 'direct write allowed'; exception when insufficient_privilege then null; end $$;
do $$ begin perform plumb_key_ok('abcdefghijklmnopqrstuv', 'x'); raise exception 'key check exposed'; exception when insufficient_privilege then null; end $$;
-- comments
select 'comment=' || body from plumb_add_comment('abcdefghijklmnopqrstuv', 'Ann', 'Raise this rail', '[1,2,3]', '[4,5,6]');
do $$ begin perform plumb_add_comment('nosuchshare_nosuchshare', 'Ann', 'x', '[]', '[]'); raise exception 'comment on missing share'; exception when others then if sqlerrm not like '%share not found%' then raise; end if; end $$;
select 'comments=' || count(*) from plumb_comments('abcdefghijklmnopqrstuv');
do $$ declare c uuid; begin select id into c from plumb_comments('abcdefghijklmnopqrstuv') limit 1;
  begin perform plumb_resolve_comment('abcdefghijklmnopqrstuv', 'wrong_key_wrong_key_wrong_key', c, true); raise exception 'resolve with wrong key'; exception when others then if sqlerrm not like '%wrong edit key%' then raise; end if; end;
  perform plumb_resolve_comment('abcdefghijklmnopqrstuv', 'k_0123456789abcdefghijklmn', c, true); end $$;
select 'resolved=' || resolved from plumb_comments('abcdefghijklmnopqrstuv');
-- a reviewer deletes their own comment with their token; nobody else's
select 'own=' || body from plumb_add_comment('abcdefghijklmnopqrstuv', 'Bo', 'Mine to delete', '[0,0,0]', '[1,1,1]', 'tok_bo_0123456789abcdef');
do $$ declare c uuid; begin select id into c from plumb_comments('abcdefghijklmnopqrstuv') where body = 'Mine to delete';
  begin perform plumb_delete_own_comment('abcdefghijklmnopqrstuv', c, 'tok_someone_else_0123456'); raise exception 'deleted someone else''s comment'; exception when others then if sqlerrm not like '%only delete your own%' then raise; end if; end;
  perform plumb_delete_own_comment('abcdefghijklmnopqrstuv', c, 'tok_bo_0123456789abcdef'); end $$;
do $$ declare c uuid; begin select id into c from plumb_comments('abcdefghijklmnopqrstuv') where body = 'Raise this rail';
  begin perform plumb_delete_own_comment('abcdefghijklmnopqrstuv', c, 'tok_bo_0123456789abcdef'); raise exception 'deleted a comment without a token'; exception when others then if sqlerrm not like '%only delete your own%' then raise; end if; end; end $$;
select 'own_left=' || count(*) from plumb_comments('abcdefghijklmnopqrstuv');
-- chat: anyone can post; only the edit key marks a message as the designer's
select 'chat1=' || owner from plumb_add_chat('abcdefghijklmnopqrstuv', 'Ann', 'Hello');
select 'chat2=' || owner from plumb_add_chat('abcdefghijklmnopqrstuv', 'Me', 'Hi Ann', 'k_0123456789abcdefghijklmn');
select 'chat3=' || owner from plumb_add_chat('abcdefghijklmnopqrstuv', 'Faker', 'I am the designer', 'wrong_key_wrong_key_wrong_key');
select 'chats=' || string_agg(body, '|' order by created_at) from plumb_chat('abcdefghijklmnopqrstuv');
do $$ begin perform * from plumb_chat; raise exception 'direct chat read allowed'; exception when insufficient_privilege then null; end $$;
-- stopping the share removes it and its comments
select 'unshare=' || coalesce(plumb_unshare('abcdefghijklmnopqrstuv', 'k_0123456789abcdefghijklmn')::text, 'ok');
select 'after=' || count(*) from plumb_get_share('abcdefghijklmnopqrstuv');
select 'after_comments=' || count(*) from plumb_comments('abcdefghijklmnopqrstuv');
select 'after_chat=' || count(*) from plumb_chat('abcdefghijklmnopqrstuv');
