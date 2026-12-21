#!/usr/bin/env bash
# Production deploy for the single-EC2 docker-compose stack.
#
#   ./deploy.sh
#
# Pulls the latest code and (re)builds + starts the stack. The frontend is produced
# as a static production build served by nginx (which also reverse-proxies /api), DB
# migrations run as the api container starts (alembic upgrade head), and only nginx's
# port 80 is exposed to the host (CloudFront terminates HTTPS in front of it).
#
# Requires a filled-in .env.prod next to this file (see .env.prod.example).
set -euo pipefail

cd "$(dirname "$0")"

COMPOSE_FILE="docker-compose.prod.yml"
ENV_FILE=".env.prod"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: $ENV_FILE not found. Copy .env.prod.example to $ENV_FILE and fill it in." >&2
  exit 1
fi

echo ">> Pulling latest code..."
git pull --ff-only

echo ">> Building and starting the stack..."
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --build

echo ">> Pruning dangling images..."
docker image prune -f >/dev/null 2>&1 || true

echo ">> Current state:"
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" ps

echo ">> Done."
