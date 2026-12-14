#!/usr/bin/env bash
# Starts a throwaway PostgreSQL cluster, applies the Supabase shim + all migrations (+ optional seed),
# and prints the connection URL. Usage: scripts/db-test-cluster.sh start|stop
set -euo pipefail
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
DIR="${BD_PGDATA:-${TMPDIR:-/tmp}/built-daily-pg}"
PORT="${BD_PGPORT:-54329}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
RUN_AS=()
if [ "$(id -u)" = "0" ]; then RUN_AS=(runuser -u postgres --); fi

case "${1:-start}" in
  start)
    "${RUN_AS[@]}" true 2>/dev/null || true
    rm -rf "$DIR"; mkdir -p "$DIR"; [ ${#RUN_AS[@]} -gt 0 ] && chown postgres "$DIR"
    "${RUN_AS[@]}" "$PGBIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
    "${RUN_AS[@]}" "$PGBIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=127.0.0.1" -l "$DIR/log" -w start >/dev/null
    PSQL=(psql -h 127.0.0.1 -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q)
    "${PSQL[@]}" -c "create database built_daily" >/dev/null
    "${PSQL[@]}" -d built_daily -f "$ROOT/supabase/tests/supabase-shim.sql" >/dev/null
    for f in "$ROOT"/supabase/migrations/*.sql; do
      "${PSQL[@]}" -d built_daily -f "$f" >/dev/null 2>"$DIR/migrate.err" || { echo "FAILED: $f"; cat "$DIR/migrate.err"; exit 1; }
    done
    if [ "${WITH_SEED:-0}" = "1" ] && [ -f "$ROOT/supabase/seed.sql" ]; then
      "${PSQL[@]}" -d built_daily -f "$ROOT/supabase/seed.sql" >/dev/null
    fi
    echo "postgres://postgres@127.0.0.1:$PORT/built_daily"
    ;;
  stop)
    "${RUN_AS[@]}" "$PGBIN/pg_ctl" -D "$DIR/data" -m fast stop >/dev/null 2>&1 || true
    rm -rf "$DIR"
    ;;
esac
