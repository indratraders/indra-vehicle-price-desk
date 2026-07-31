#!/usr/bin/env sh
set -eu

if [ ! -f .env ]; then
  echo "Configuration is missing. Run ./scripts/configure.sh first."
  exit 1
fi

set -a
. ./.env
set +a

mkdir -p backups
indra_backup_file="backups/indra-vehicle-prices-$(date +%Y%m%d-%H%M%S).dump"

if ! docker compose exec -T database \
  pg_dump \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  --format custom \
  --no-owner \
  > "$indra_backup_file"; then
  rm -f "$indra_backup_file"
  echo "Backup failed."
  exit 1
fi

chmod 600 "$indra_backup_file"
echo "Backup created: $indra_backup_file"
