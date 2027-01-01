#!/usr/bin/env bash
# Disposable local PostgreSQL runner for Phase 2A.1.
# Never points at VL NEW, production, or any remote database.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
PGBIN="${PGBIN:-/opt/homebrew/opt/postgresql@15/bin}"
PGDATA="${PGDATA:-/tmp/academy-2a1-pgdata}"
PGHOST="${PGHOST:-/tmp/academy-2a1-pg}"
PGPORT="${PGPORT:-55432}"
PGUSER="${PGUSER:-academy_tester}"
DBNAME="${DBNAME:-academy_2a1}"
OUT="${OUT:-/tmp/academy-2a1-test-output.txt}"

psql_db() {
  "$PGBIN/psql" -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$1" -v ON_ERROR_STOP=1 -P pager=off "${@:2}"
}

{
  echo "Phase 2A.1 local PostgreSQL validation"
  echo "Started: $(date '+%Y-%m-%d %H:%M:%S %Z')"
  echo "Cluster: disposable local PostgreSQL, socket $PGHOST port $PGPORT"
  echo "Database: $DBNAME"
  echo "Production access: none"
  echo

  if ! "$PGBIN/pg_isready" -h "$PGHOST" -p "$PGPORT" >/dev/null; then
    echo "BLOCKER: disposable local PostgreSQL is not running on $PGHOST:$PGPORT"
    exit 2
  fi

  psql_db postgres -c "drop database if exists ${DBNAME};"
  psql_db postgres -c "create database ${DBNAME};"
  echo "== stub =="
  psql_db "$DBNAME" -f "$ROOT/001-academy-foundation-local-stub.sql"
  echo "== forward migration =="
  psql_db "$DBNAME" -f "$ROOT/001-academy-foundation.sql"
  echo "== post-migration validation =="
  psql_db "$DBNAME" -f "$ROOT/001-academy-foundation-validate.sql"
  echo "== assertion suite =="
  psql_db "$DBNAME" -f "$ROOT/001-academy-foundation-tests.sql"

  echo "== 10 concurrent enrollment creation =="
  psql_db "$DBNAME" -c "
    insert into public.academy_courses (id, organization_id, code, status)
    values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbc1', '11111111-1111-4111-8111-111111111111', 'VL-CONCURRENT', 'draft');
    insert into public.academy_course_versions (
      id, organization_id, course_id, version_number, status, title, category, audience, estimated_duration_minutes
    ) values (
      'cccccccc-cccc-4ccc-8ccc-ccccccccccc9',
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbc1',
      1, 'draft', 'Concurrent', 'Foundation', 'vl_chauffeur', 10
    );
  "
  set +e
  "$PGBIN/psql" -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$DBNAME" -v ON_ERROR_STOP=1 -c "
    insert into public.academy_enrolments (
      organization_id, course_id, course_version_id, driver_id, cycle_number, status
    ) values (
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbc1',
      'cccccccc-cccc-4ccc-8ccc-ccccccccccc9',
      '33333333-3333-4333-8333-333333333333',
      1, 'active'
    );
  " >/tmp/academy-2a1-concurrent-a.txt 2>&1 &
  pid_a=$!
  "$PGBIN/psql" -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$DBNAME" -v ON_ERROR_STOP=1 -c "
    insert into public.academy_enrolments (
      organization_id, course_id, course_version_id, driver_id, cycle_number, status
    ) values (
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbc1',
      'cccccccc-cccc-4ccc-8ccc-ccccccccccc9',
      '33333333-3333-4333-8333-333333333333',
      1, 'active'
    );
  " >/tmp/academy-2a1-concurrent-b.txt 2>&1 &
  pid_b=$!
  wait "$pid_a"
  status_a=$?
  wait "$pid_b"
  status_b=$?
  set -e
  echo "concurrent session A exit=$status_a"
  cat /tmp/academy-2a1-concurrent-a.txt
  echo "concurrent session B exit=$status_b"
  cat /tmp/academy-2a1-concurrent-b.txt
  concurrent_count="$(psql_db "$DBNAME" -Atc "select count(*) from public.academy_enrolments where course_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbc1';")"
  if [[ "$concurrent_count" != "1" ]]; then
    echo "FAIL 10 concurrent enrollment creation left $concurrent_count rows"
    exit 1
  fi
  if [[ "$status_a" -eq 0 && "$status_b" -eq 0 ]]; then
    echo "FAIL 10 both concurrent sessions succeeded"
    exit 1
  fi
  if [[ "$status_a" -ne 0 && "$status_b" -ne 0 ]]; then
    echo "FAIL 10 both concurrent sessions failed"
    exit 1
  fi
  echo "PASS 10 concurrent enrollment creation kept a single row"

  echo "== 16 rollback on a second empty disposable database =="
  psql_db postgres -c "drop database if exists academy_2a1_rollback;"
  psql_db postgres -c "create database academy_2a1_rollback;"
  psql_db academy_2a1_rollback -f "$ROOT/001-academy-foundation-local-stub.sql"
  psql_db academy_2a1_rollback -f "$ROOT/001-academy-foundation.sql"
  psql_db academy_2a1_rollback -f "$ROOT/001-academy-foundation-rollback.sql"
  leftover="$(psql_db academy_2a1_rollback -Atc "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname like 'academy_%';")"
  reused="$(psql_db academy_2a1_rollback -Atc "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname in ('organizations','organization_members','drivers');")"
  if [[ "$leftover" != "0" ]]; then
    echo "FAIL 16 rollback left $leftover Academy relations"
    exit 1
  fi
  if [[ "$reused" != "3" ]]; then
    echo "FAIL 16 rollback altered reused identity tables"
    exit 1
  fi
  echo "PASS 16 migration and empty rollback preserved reused tables"

  echo
  echo "Finished: $(date '+%Y-%m-%d %H:%M:%S %Z')"
  echo "RESULT: local executable suite completed"
} 2>&1 | tee "$OUT"
