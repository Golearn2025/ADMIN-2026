#!/usr/bin/env bash
# Disposable local PostgreSQL runner for Phase 2A.2.
# Never points at VL NEW, production, or any remote database.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
PGBIN="${PGBIN:-/opt/homebrew/opt/postgresql@15/bin}"
PGDATA="${PGDATA:-/tmp/academy-2a2-pgdata}"
PGHOST="${PGHOST:-/tmp/academy-2a2-pg}"
PGPORT="${PGPORT:-55433}"
PGUSER="${PGUSER:-academy_tester}"
DBNAME="${DBNAME:-academy_2a2}"
OUT="${OUT:-/tmp/academy-2a2-test-output.txt}"

psql_db() {
  "$PGBIN/psql" -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$1" -v ON_ERROR_STOP=1 -P pager=off "${@:2}"
}

{
  echo "Phase 2A.2 local PostgreSQL validation"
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
  " >/tmp/academy-2a2-concurrent-a.txt 2>&1 &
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
  " >/tmp/academy-2a2-concurrent-b.txt 2>&1 &
  pid_b=$!
  wait "$pid_a"
  status_a=$?
  wait "$pid_b"
  status_b=$?
  set -e
  echo "concurrent session A exit=$status_a"
  cat /tmp/academy-2a2-concurrent-a.txt
  echo "concurrent session B exit=$status_b"
  cat /tmp/academy-2a2-concurrent-b.txt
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

  echo "== 2A.2 concurrent conversion and progress races =="
  psql_db "$DBNAME" -c "
    insert into public.academy_courses (id, organization_id, code, status)
    values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbc2', '11111111-1111-4111-8111-111111111111', 'VL-CONVERT', 'draft');
    insert into public.academy_course_versions (
      id, organization_id, course_id, version_number, status, title, category, audience, estimated_duration_minutes
    ) values (
      'cccccccc-cccc-4ccc-8ccc-cccccccccc10',
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbc2',
      1, 'draft', 'Convert', 'Foundation', 'vl_chauffeur', 10
    );
    insert into public.academy_modules (id, organization_id, course_version_id, title, summary, sort_order)
    values ('dddddddd-dddd-4ddd-8ddd-dddddddddd10', '11111111-1111-4111-8111-111111111111', 'cccccccc-cccc-4ccc-8ccc-cccccccccc10', 'Race', 'Race', 1);
    insert into public.academy_lessons (
      id, organization_id, module_id, course_version_id, title, template, minutes, sort_order
    ) values (
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee10',
      '11111111-1111-4111-8111-111111111111',
      'dddddddd-dddd-4ddd-8ddd-dddddddddd10',
      'cccccccc-cccc-4ccc-8ccc-cccccccccc10',
      'Race lesson', 'text', 2, 1
    );
    insert into public.academy_learners (id, organization_id, display_name, status) values
      ('ffffffff-ffff-4fff-8fff-ffffffffff10', '11111111-1111-4111-8111-111111111111', 'Race learner A', 'active'),
      ('ffffffff-ffff-4fff-8fff-ffffffffff11', '11111111-1111-4111-8111-111111111111', 'Race learner B', 'active'),
      ('ffffffff-ffff-4fff-8fff-ffffffffff12', '11111111-1111-4111-8111-111111111111', 'Race learner C', 'active');
    insert into public.academy_enrolments (
      organization_id, course_id, course_version_id, learner_id, cycle_number, status
    ) values (
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbc2',
      'cccccccc-cccc-4ccc-8ccc-cccccccccc10',
      'ffffffff-ffff-4fff-8fff-ffffffffff10',
      1, 'active'
    );
  "

  run_pair() {
    local sql_a="$1"
    local sql_b="$2"
    local out_a="$3"
    local out_b="$4"
    set +e
    "$PGBIN/psql" -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$DBNAME" -v ON_ERROR_STOP=1 -c "$sql_a" >"$out_a" 2>&1 &
    local pid1=$!
    "$PGBIN/psql" -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$DBNAME" -v ON_ERROR_STOP=1 -c "$sql_b" >"$out_b" 2>&1 &
    local pid2=$!
    wait "$pid1"
    pair_a=$?
    wait "$pid2"
    pair_b=$?
    set -e
    echo "pair A exit=$pair_a"
    cat "$out_a"
    echo "pair B exit=$pair_b"
    cat "$out_b"
  }

  echo "-- conversion versus driver enrolment"
  run_pair \
    "select public.academy_link_learner_to_driver('11111111-1111-4111-8111-111111111111','ffffffff-ffff-4fff-8fff-ffffffffff10','88888888-8888-4888-8888-888888888881');" \
    "insert into public.academy_enrolments (organization_id, course_id, course_version_id, driver_id, cycle_number, status) values ('11111111-1111-4111-8111-111111111111','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbc2','cccccccc-cccc-4ccc-8ccc-cccccccccc10','88888888-8888-4888-8888-888888888881',1,'active');" \
    /tmp/academy-2a2-race-convert-driver-a.txt \
    /tmp/academy-2a2-race-convert-driver-b.txt
  linked_a="$(psql_db "$DBNAME" -Atc "select linked_driver_id is not null from public.academy_learners where id = 'ffffffff-ffff-4fff-8fff-ffffffffff10';")"
  driver_rows="$(psql_db "$DBNAME" -Atc "select count(*) from public.academy_enrolments where driver_id = '88888888-8888-4888-8888-888888888881' and course_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbc2';")"
  if [[ "$pair_a" -eq 0 && "$pair_b" -eq 0 ]]; then
    echo "FAIL conversion versus driver enrolment: both sessions succeeded"
    exit 1
  fi
  if [[ "$linked_a" == "t" && "$driver_rows" != "0" ]]; then
    echo "FAIL conversion versus driver enrolment left a linked driver enrolment beside the learner path"
    exit 1
  fi
  if [[ "$pair_a" -ne 0 && "$pair_b" -ne 0 ]]; then
    echo "FAIL conversion versus driver enrolment: both sessions failed"
    exit 1
  fi
  echo "PASS conversion versus driver enrolment"

  echo "-- conversion versus learner enrolment"
  run_pair \
    "select public.academy_link_learner_to_driver('11111111-1111-4111-8111-111111111111','ffffffff-ffff-4fff-8fff-ffffffffff11','88888888-8888-4888-8888-888888888882');" \
    "insert into public.academy_enrolments (organization_id, course_id, course_version_id, learner_id, cycle_number, status) values ('11111111-1111-4111-8111-111111111111','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbc2','cccccccc-cccc-4ccc-8ccc-cccccccccc10','ffffffff-ffff-4fff-8fff-ffffffffff11',1,'active');" \
    /tmp/academy-2a2-race-convert-learner-a.txt \
    /tmp/academy-2a2-race-convert-learner-b.txt
  learner_rows="$(psql_db "$DBNAME" -Atc "select count(*) from public.academy_enrolments where learner_id = 'ffffffff-ffff-4fff-8fff-ffffffffff11';")"
  linked_b="$(psql_db "$DBNAME" -Atc "select linked_driver_id is not null from public.academy_learners where id = 'ffffffff-ffff-4fff-8fff-ffffffffff11';")"
  if [[ "$linked_b" == "t" && "$learner_rows" != "0" ]]; then
    echo "PASS conversion versus learner enrolment kept a single historical learner path"
  elif [[ "$linked_b" == "f" && "$learner_rows" == "1" ]]; then
    echo "PASS conversion versus learner enrolment left the learner unlinked with one enrolment"
  elif [[ "$linked_b" == "t" && "$learner_rows" == "0" ]]; then
    echo "PASS conversion versus learner enrolment linked first and rejected the new learner enrolment"
  else
    echo "FAIL conversion versus learner enrolment linked=$linked_b rows=$learner_rows"
    exit 1
  fi

  echo "-- two conversions of the same learner"
  run_pair \
    "select public.academy_link_learner_to_driver('11111111-1111-4111-8111-111111111111','ffffffff-ffff-4fff-8fff-ffffffffff12','88888888-8888-4888-8888-888888888883');" \
    "select public.academy_link_learner_to_driver('11111111-1111-4111-8111-111111111111','ffffffff-ffff-4fff-8fff-ffffffffff12','88888888-8888-4888-8888-888888888883');" \
    /tmp/academy-2a2-race-two-convert-a.txt \
    /tmp/academy-2a2-race-two-convert-b.txt
  audit_links="$(psql_db "$DBNAME" -Atc "select count(*) from public.academy_audit where action = 'learner.linked_to_driver' and object_id = 'ffffffff-ffff-4fff-8fff-ffffffffff12';")"
  linked_c="$(psql_db "$DBNAME" -Atc "select linked_driver_id from public.academy_learners where id = 'ffffffff-ffff-4fff-8fff-ffffffffff12';")"
  if [[ "$pair_a" -ne 0 || "$pair_b" -ne 0 ]]; then
    echo "FAIL two conversions: a session failed"
    exit 1
  fi
  if [[ "$audit_links" != "1" || "$linked_c" != "88888888-8888-4888-8888-888888888883" ]]; then
    echo "FAIL two conversions audit=$audit_links linked=$linked_c"
    exit 1
  fi
  echo "PASS two conversions remained idempotent"

  echo "-- concurrent enrolment closure and progress update"
  psql_db "$DBNAME" -c "
    insert into public.academy_enrolments (
      id, organization_id, course_id, course_version_id, driver_id, cycle_number, status
    ) values (
      '99999999-9999-4999-8999-999999999981',
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbc2',
      'cccccccc-cccc-4ccc-8ccc-cccccccccc10',
      '77777777-7777-4777-8777-777777777777',
      2, 'active'
    );
    insert into public.academy_lesson_progress (
      id, organization_id, enrolment_id, lesson_id, course_version_id, status
    ) values (
      '99999999-9999-4999-8999-999999999982',
      '11111111-1111-4111-8111-111111111111',
      '99999999-9999-4999-8999-999999999981',
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee10',
      'cccccccc-cccc-4ccc-8ccc-cccccccccc10',
      'in_progress'
    );
  "
  run_pair \
    "update public.academy_enrolments set status = 'withdrawn', updated_at = now() where id = '99999999-9999-4999-8999-999999999981';" \
    "update public.academy_lesson_progress set selected_answer_id = 'race', updated_at = now() where id = '99999999-9999-4999-8999-999999999982';" \
    /tmp/academy-2a2-race-close-progress-a.txt \
    /tmp/academy-2a2-race-close-progress-b.txt
  closed_status="$(psql_db "$DBNAME" -Atc "select status from public.academy_enrolments where id = '99999999-9999-4999-8999-999999999981';")"
  progress_answer="$(psql_db "$DBNAME" -Atc "select coalesce(selected_answer_id, '') from public.academy_lesson_progress where id = '99999999-9999-4999-8999-999999999982';")"
  if [[ "$closed_status" != "withdrawn" ]]; then
    echo "FAIL concurrent closure did not withdraw the enrolment"
    exit 1
  fi
  if [[ "$pair_b" -eq 0 && "$progress_answer" == "race" ]]; then
    echo "PASS concurrent progress update committed before closure"
  elif [[ "$pair_b" -ne 0 && "$progress_answer" != "race" ]]; then
    echo "PASS concurrent progress update rejected after closure"
  else
    echo "FAIL concurrent closure/progress pair_b=$pair_b answer=$progress_answer"
    exit 1
  fi

  echo "-- concurrent conversion and existing enrolment update"
  psql_db "$DBNAME" -c "
    insert into public.drivers (id, organization_id)
    values ('88888888-8888-4888-8888-888888888886', '11111111-1111-4111-8111-111111111111');
    insert into public.academy_learners (id, organization_id, display_name, status)
    values ('ffffffff-ffff-4fff-8fff-ffffffffff13', '11111111-1111-4111-8111-111111111111', 'Update race learner', 'active');
    insert into public.academy_enrolments (
      id, organization_id, course_id, course_version_id, learner_id, cycle_number, status
    ) values (
      '99999999-9999-4999-8999-999999999983',
      '11111111-1111-4111-8111-111111111111',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbc2',
      'cccccccc-cccc-4ccc-8ccc-cccccccccc10',
      'ffffffff-ffff-4fff-8fff-ffffffffff13',
      1, 'active'
    );
  "
  run_pair \
    "select public.academy_link_learner_to_driver('11111111-1111-4111-8111-111111111111','ffffffff-ffff-4fff-8fff-ffffffffff13','88888888-8888-4888-8888-888888888886');" \
    "update public.academy_enrolments set updated_at = now() where id = '99999999-9999-4999-8999-999999999983';" \
    /tmp/academy-2a2-race-convert-update-a.txt \
    /tmp/academy-2a2-race-convert-update-b.txt
  if rg -q 'deadlock detected' /tmp/academy-2a2-race-convert-update-a.txt /tmp/academy-2a2-race-convert-update-b.txt; then
    echo "FAIL conversion versus enrolment update deadlocked"
    exit 1
  fi
  if [[ "$pair_a" -ne 0 || "$pair_b" -ne 0 ]]; then
    echo "FAIL conversion versus enrolment update: a session failed"
    exit 1
  fi
  linked_update="$(psql_db "$DBNAME" -Atc "select linked_driver_id from public.academy_learners where id = 'ffffffff-ffff-4fff-8fff-ffffffffff13';")"
  learner_kept="$(psql_db "$DBNAME" -Atc "select learner_id from public.academy_enrolments where id = '99999999-9999-4999-8999-999999999983';")"
  if [[ "$linked_update" != "88888888-8888-4888-8888-888888888886" || "$learner_kept" != "ffffffff-ffff-4fff-8fff-ffffffffff13" ]]; then
    echo "FAIL conversion versus enrolment update changed history"
    exit 1
  fi
  echo "PASS conversion versus enrolment update completed without deadlock"

  echo "== 16 rollback on a second empty disposable database =="
  psql_db postgres -c "drop database if exists academy_2a2_rollback;"
  psql_db postgres -c "create database academy_2a2_rollback;"
  psql_db academy_2a2_rollback -f "$ROOT/001-academy-foundation-local-stub.sql"
  psql_db academy_2a2_rollback -f "$ROOT/001-academy-foundation.sql"
  psql_db academy_2a2_rollback -f "$ROOT/001-academy-foundation-rollback.sql"
  leftover="$(psql_db academy_2a2_rollback -Atc "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname like 'academy_%';")"
  reused="$(psql_db academy_2a2_rollback -Atc "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname in ('organizations','organization_members','drivers');")"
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
