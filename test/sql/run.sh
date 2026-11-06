#!/bin/sh
# Checks docs/supabase-setup.sql in a throwaway Postgres (needs postgres 14+ binaries; skipped otherwise).
set -e
B=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1)
[ -x "$B/initdb" ] || { echo "SKIP: no Postgres binaries"; exit 0; }
D=$(mktemp -d /tmp/plumbsql.XXXX); chmod 777 "$D"
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else sh -c "$*"; fi; }
run "$B/initdb -D $D/data -A trust -U postgres >/dev/null"
run "$B/pg_ctl -D $D/data -o '-p 55433 -k $D' -l $D/log -w start >/dev/null"
trap 'run "$B/pg_ctl -D $D/data -m immediate stop >/dev/null"; rm -rf "$D"' EXIT
P="psql -h $D -p 55433 -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "create role anon nologin; create role authenticated nologin; create schema extensions; create extension pgcrypto schema extensions;" >/dev/null
[ -n "$PLUMB_OLD_SQL" ] && $P -f "$PLUMB_OLD_SQL" >/dev/null; $P -f "$(dirname "$0")/../../docs/supabase-setup.sql" >/dev/null 2>&1 || $P -f "$(dirname "$0")/../../docs/supabase-setup.sql"
$P -f "$(dirname "$0")/supabase.test.sql"
