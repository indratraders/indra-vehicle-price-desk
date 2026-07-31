#!/usr/bin/env sh
set -eu

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is not installed. Install Docker Engine and the Compose plugin first."
  exit 1
fi

if [ ! -f .env ]; then
  echo "Configuration is missing. Run ./scripts/configure.sh first."
  exit 1
fi

if [ ! -f nginx/certs/fullchain.pem ] || [ ! -f nginx/certs/privkey.pem ]; then
  echo "HTTPS certificate files are missing from nginx/certs."
  exit 1
fi

docker compose build
docker compose up -d
docker compose ps

echo "Deployment started. The application will become available after its health checks pass."
