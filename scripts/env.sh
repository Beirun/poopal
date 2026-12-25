#!/usr/bin/env bash
# Start, stop, and reset the development stack (FR-077, FR-079). Needs only Docker, so it works without Node or
# pnpm on your machine: run it as `bash scripts/env.sh <command>` or, with pnpm, `pnpm env:<command>`.
#
#   up [service...]      start everything (or the named services and what they need), and wait until it is ready
#   down                 stop everything. Data stays in Docker volumes
#   reset [service...]   delete all data, then start again: migrations and the sample data load on the way up
#
# `docker compose up -d` does the same as `up`. This script adds the wait and prints the addresses.
set -euo pipefail
cd "$(dirname "$0")/.."

addresses() {
  echo "App:             http://localhost:${WEB_PORT:-1420}"
  echo "API:             http://localhost:${API_PORT:-8787}"
  echo "Mailpit:         http://localhost:${MAILPIT_PORT:-8025}"
  echo "Storage console: http://localhost:${S3_CONSOLE_PORT:-9001}"
}

# Ports moved in .env should show up in the printed addresses too.
if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

command="${1:-}"
shift || true
case "$command" in
  up)
    docker compose up -d --build --wait "$@"
    addresses
    ;;
  down)
    docker compose down
    ;;
  reset)
    docker compose down -v
    docker compose up -d --build --wait "$@"
    echo "The stack was reset and the sample data loaded."
    addresses
    ;;
  *)
    echo "usage: scripts/env.sh up|down|reset [service...]" >&2
    exit 2
    ;;
esac
