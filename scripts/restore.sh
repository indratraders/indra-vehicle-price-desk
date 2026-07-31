#!/usr/bin/env sh
set -eu

if [ "$#" -ne 1 ] || [ ! -f "$1" ]; then
  echo "Usage: ./scripts/restore.sh backups/your-backup.dump"
  exit 1
fi

if [ ! -f .env ]; then
  echo "Configuration is missing."
  exit 1
fi

set -a
. ./.env
set +a

printf "This replaces the current application database. Type RESTORE to continue: "
read -r indra_confirmation
if [ "$indra_confirmation" != "RESTORE" ]; then
  echo "Restore cancelled."
  exit 1
fi

docker compose stop nginx application

if ! docker compose exec -T database \
  pg_restore \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  --clean \
  --if-exists \
  --no-owner \
  < "$1"; then
  docker compose start application nginx
  echo "Restore failed. The application services were started again."
  exit 1
fi

docker compose start application nginx
echo "Database restored and the application restarted."
