#!/usr/bin/env bash
# Starts a throwaway PostgreSQL cluster, applies migrations, runs the RLS suite, tears it down.
set -euo pipefail
cd "$(dirname "$0")/.."
URL=$(./scripts/db-test-cluster.sh start | tail -1)
trap './scripts/db-test-cluster.sh stop >/dev/null 2>&1 || true' EXIT
RLS_DATABASE_URL="$URL" npx vitest run tests/rls
