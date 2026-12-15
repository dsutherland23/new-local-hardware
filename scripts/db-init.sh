#!/usr/bin/env bash
set -euo pipefail

PGDATA=".pgdata"
PGPORT="54329"
DBNAME="hardware_store"

if [ ! -d "$PGDATA" ]; then
  initdb -D "$PGDATA" -U hardware_app --auth=trust --encoding=UTF8 --locale=C
fi

if ! pg_isready -h /tmp -p "$PGPORT" >/dev/null 2>&1; then
  pg_ctl -D "$PGDATA" -l "$PGDATA/logfile" -o "-p $PGPORT -k /tmp" start
fi

if ! psql -h /tmp -p "$PGPORT" -U hardware_app -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$DBNAME'" | grep -q 1; then
  createdb -h /tmp -p "$PGPORT" -U hardware_app "$DBNAME"
fi

echo "PostgreSQL ready on localhost:$PGPORT (database: $DBNAME, user: hardware_app)"
