#!/usr/bin/env bash
# Disposable local PostgreSQL for Academy Phase 2B.
# Never points at VL NEW, production, or any remote database.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
PGBIN="${PGBIN:-/opt/homebrew/opt/postgresql@15/bin}"
PGDATA="${ACADEMY_PGDATA:-/tmp/academy-2b-pgdata}"
PGHOST="${ACADEMY_PGHOST:-127.0.0.1}"
PGPORT="${ACADEMY_PGPORT:-55435}"
PGUSER="${ACADEMY_PGUSER:-academy_2b}"
DBNAME="${ACADEMY_PGDATABASE:-academy_2b}"

psql_db() {
  "$PGBIN/psql" -h "$PGHOST" -p "$PGPORT" -U "$PGUSER" -d "$1" -v ON_ERROR_STOP=1 -P pager=off "${@:2}"
}

if [[ "$PGHOST" != "127.0.0.1" && "$PGHOST" != "localhost" && "$PGHOST" != "/tmp/"* ]]; then
  echo "Refusing non-local Academy database host."
  exit 2
fi

if ! "$PGBIN/pg_isready" -h "$PGHOST" -p "$PGPORT" >/dev/null 2>&1; then
  if [[ ! -d "$PGDATA" ]]; then
    "$PGBIN/initdb" -D "$PGDATA" --auth=trust --username="$PGUSER" >/tmp/academy-2b-initdb.log
  fi
  "$PGBIN/pg_ctl" -D "$PGDATA" -o "-p $PGPORT -h $PGHOST" -l /tmp/academy-2b-postgres.log start
  sleep 1
fi

if ! "$PGBIN/pg_isready" -h "$PGHOST" -p "$PGPORT" >/dev/null; then
  echo "BLOCKER: disposable local PostgreSQL is not running on $PGHOST:$PGPORT"
  exit 2
fi

psql_db postgres -c "drop database if exists ${DBNAME};"
psql_db postgres -c "create database ${DBNAME};"
psql_db "$DBNAME" -f "$ROOT/001-academy-foundation-local-stub.sql"
psql_db "$DBNAME" -f "$ROOT/002-phase-2b-local-stub-display.sql"
psql_db "$DBNAME" -f "$ROOT/001-academy-foundation.sql"
if [[ "${ACADEMY_SEED:-1}" == "1" ]]; then
  psql_db "$DBNAME" -f "$ROOT/002-phase-2b-local-seed.sql"
fi

echo "Academy Phase 2B disposable database ready: postgresql://${PGUSER}@${PGHOST}:${PGPORT}/${DBNAME}"
