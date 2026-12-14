#!/usr/bin/env bash
# Updates Restaurandom in place: backs up the data (keeping only the newest
# few backups), pulls the latest code and image, restarts, and removes the
# old image. Your data volume and .env are kept. Run as root:
#
#   /opt/restaurandom/deploy/update.sh
set -euo pipefail

cd "$(dirname "$0")/.."
deploy/backup.sh
git pull --ff-only
docker compose pull
docker compose up -d
docker image prune -f >/dev/null
echo "Updated to $(git rev-parse --short HEAD)."
