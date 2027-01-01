#!/usr/bin/env bash
# Runs 004 on a throwaway local PostgreSQL cluster with a stub storage schema.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
PGBIN="${PGBIN:-/opt/homebrew/opt/postgresql@15/bin}"
DIR="$(mktemp -d /tmp/academy-media-pg.XXXX)"
export LC_ALL=C
trap '"$PGBIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
"$PGBIN/initdb" -D "$DIR/data" -U tester -A trust >/dev/null
"$PGBIN/pg_ctl" -D "$DIR/data" -o "-k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
q() { "$PGBIN/psql" -h "$DIR" -U tester -d postgres -v ON_ERROR_STOP=1 -q "$@"; }
q -f "$ROOT/001-academy-foundation-local-stub.sql" >/dev/null
q -f "$ROOT/001-academy-foundation.sql" >/dev/null
q -f "$ROOT/003-academy-atomic-draft-course.sql" >/dev/null
q >/dev/null <<'SQL'
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, version text, archived_at timestamptz, is_delete_marker boolean default false, unique (bucket_id, name));
alter table storage.objects enable row level security;
alter table storage.buckets enable row level security;
create policy open_all on storage.objects for all to authenticated using (true) with check (true);
grant usage on schema storage to service_role, authenticated;
grant all on storage.objects to service_role, authenticated;
insert into organizations values ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222');
insert into academy_courses(id, organization_id, code) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', '11111111-1111-4111-8111-111111111111', 'VL-CF-001');
insert into academy_course_versions(id, organization_id, course_id, version_number, title, category, audience, estimated_duration_minutes) values ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', '11111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 1, 'T', 'C', 'vl_chauffeur', 10);
insert into academy_modules(id, organization_id, course_version_id, title, sort_order) values ('dddddddd-dddd-4ddd-8ddd-ddddddddddd1', '11111111-1111-4111-8111-111111111111', 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1', 'M', 1);
SQL
q -f "$ROOT/004-academy-media-library-preflight.sql" >/dev/null
q -f "$ROOT/004-academy-media-library.sql" >/dev/null
q -f "$ROOT/004-academy-media-library-validate.sql" >/dev/null
q -f "$ROOT/004-academy-media-library-rollback.sql" >/dev/null
q -f "$ROOT/004-academy-media-library.sql" >/dev/null
q -f "$ROOT/004-academy-media-library-tests.sql" >/dev/null
if q -f "$ROOT/004-academy-media-library-rollback.sql" >/dev/null 2>&1; then echo "FAIL rollback with media"; exit 1; fi
echo "PASS rollback refused with media"
