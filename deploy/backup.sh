#!/usr/bin/env bash
# Backs up Restaurandom's data (the SQLite database and the session secret)
# into a timestamped .tgz and keeps only the newest few, so backups never
# pile up. Run as root from the app folder (/opt/restaurandom):
#
#   deploy/backup.sh            # keep the newest 3 (default)
#   BACKUP_KEEP=5 deploy/backup.sh
#
# Restore: docker compose down (never -v), then
#   docker run --rm -v restaurandom-data:/data -v "$PWD/backups:/b" alpine \
#     sh -c 'rm -f /data/restaurandom.db-wal /data/restaurandom.db-shm && tar xzf /b/<file>.tgz -C /data && chown -R 1000:1000 /data'
# and docker compose up -d.
set -euo pipefail

cd "$(dirname "$0")/.."
BACKUP_DIR=${BACKUP_DIR:-backups}
KEEP=${BACKUP_KEEP:-3}

if ! docker compose ps --status running --services 2>/dev/null | grep -qx restaurandom; then
  echo "Restaurandom isn't running; nothing to back up." >&2
  exit 0
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
out="$BACKUP_DIR/restaurandom-$(date +%Y%m%d-%H%M%S).tgz"

# VACUUM INTO takes a consistent copy of the database while the app keeps running.
docker compose exec -T restaurandom sh -c '
  set -e
  rm -rf /tmp/rr-backup && mkdir -p /tmp/rr-backup
  node -e "new (require(\"node:sqlite\").DatabaseSync)(\"/data/restaurandom.db\").exec(\"VACUUM INTO \x27/tmp/rr-backup/restaurandom.db\x27\")"
  [ -f /data/session-secret ] && cp /data/session-secret /tmp/rr-backup/
  tar czf - -C /tmp/rr-backup .
  rm -rf /tmp/rr-backup
' > "$out.part"
mv "$out.part" "$out"
chmod 600 "$out"
echo "Backed up to $out ($(du -h "$out" | cut -f1))"

# Rotate: keep only the newest $KEEP backups.
ls -1t "$BACKUP_DIR"/*.tgz 2>/dev/null | tail -n +"$((KEEP + 1))" | while read -r old; do
  rm -f -- "$old"
  echo "Removed old backup $old"
done
