#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_DIR"

if [[ ! -f .env ]]; then
  echo "Error: .env not found in $PROJECT_DIR" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

BACKUP_DIR="$PROJECT_DIR/backups"
mkdir -p "$BACKUP_DIR"

TIMESTAMP="$(date +%F_%H%M%S)"
OUT_FILE="$BACKUP_DIR/factory_${TIMESTAMP}.sql.gz"

docker compose exec -T db pg_dump -U "${POSTGRES_USER:-factory_user}" "${POSTGRES_DB:-factory_management}" \
  | gzip -9 > "$OUT_FILE"

if [[ ! -s "$OUT_FILE" ]]; then
  echo "Error: backup file is empty ($OUT_FILE)" >&2
  rm -f "$OUT_FILE"
  exit 1
fi

# Retain 14 days of daily backups
find "$BACKUP_DIR" -type f -name 'factory_*.sql.gz' -mtime +14 -delete

echo "Backup saved: $OUT_FILE ($(du -h "$OUT_FILE" | cut -f1))"
