#!/usr/bin/env bash
# One command each to start, stop, and reset the development environment (FR-077, FR-079).
#   pnpm env:up      start Postgres, storage, Mailpit, and the API
#   pnpm env:down    stop everything (data stays in Docker volumes)
#   pnpm env:reset   drop all data, start fresh, run migrations and the seed
set -euo pipefail
cd "$(dirname "$0")/.."

wait_for_storage() {
  echo "Waiting for storage..."
  for _ in $(seq 1 60); do
    if curl -fsS -o /dev/null http://localhost:9000/minio/health/live 2>/dev/null; then return 0; fi
    sleep 1
  done
  echo "Storage did not become ready." >&2
  exit 1
}

prepare() {
  docker compose up -d --wait postgres mailpit s3
  wait_for_storage
  pnpm --filter @poopal/api run --if-present bucket:create
  if [ -d apps/api/drizzle ]; then pnpm --filter @poopal/api run db:migrate; fi
}

case "${1:-}" in
  up)
    prepare
    docker compose up -d api
    echo "Environment is up. API: http://localhost:8787  Mailpit: http://localhost:8025  Storage console: http://localhost:9001"
    ;;
  down)
    docker compose down
    ;;
  reset)
    docker compose down -v
    prepare
    pnpm --filter @poopal/api run --if-present seed
    docker compose up -d api
    echo "Environment was reset and seeded."
    ;;
  *)
    echo "usage: scripts/env.sh up|down|reset" >&2
    exit 2
    ;;
esac
