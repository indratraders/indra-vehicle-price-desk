#!/usr/bin/env sh
set -eu

umask 077

if [ -f .env ]; then
  echo "A server configuration already exists in .env."
  echo "It was not overwritten because changing the database password can disconnect an existing installation."
  exit 1
fi

if ! command -v openssl >/dev/null 2>&1; then
  echo "OpenSSL is required to create secure secrets and the initial certificate."
  exit 1
fi

indra_restore_terminal() {
  stty echo 2>/dev/null || true
}
trap indra_restore_terminal EXIT HUP INT TERM

printf "Internal host name [vehicle-prices.indra.internal]: "
read -r indra_internal_host
indra_internal_host=${indra_internal_host:-vehicle-prices.indra.internal}

case "$indra_internal_host" in
  *[!A-Za-z0-9.-]* | .* | *.)
    echo "The internal host name contains invalid characters."
    exit 1
    ;;
esac

printf "Administrator username [admin]: "
read -r indra_admin_username
indra_admin_username=${indra_admin_username:-admin}

printf "View-only username [user]: "
read -r indra_user_username
indra_user_username=${indra_user_username:-user}

case "$indra_admin_username" in
  "" | *[!A-Za-z0-9._-]*)
    echo "Usernames may contain only letters, numbers, dots, underscores, and hyphens."
    exit 1
    ;;
esac

case "$indra_user_username" in
  "" | *[!A-Za-z0-9._-]*)
    echo "Usernames may contain only letters, numbers, dots, underscores, and hyphens."
    exit 1
    ;;
esac

printf "Administrator password: "
stty -echo
read -r indra_admin_password
stty echo
printf "\n"

printf "Confirm administrator password: "
stty -echo
read -r indra_admin_password_confirmation
stty echo
printf "\n"

if [ "$indra_admin_password" != "$indra_admin_password_confirmation" ]; then
  echo "Administrator passwords do not match."
  exit 1
fi

printf "View-only user password: "
stty -echo
read -r indra_user_password
stty echo
printf "\n"

printf "Confirm view-only user password: "
stty -echo
read -r indra_user_password_confirmation
stty echo
printf "\n"

if [ "$indra_user_password" != "$indra_user_password_confirmation" ]; then
  echo "View-only user passwords do not match."
  exit 1
fi

if [ "${#indra_admin_password}" -lt 10 ] || [ "${#indra_user_password}" -lt 10 ]; then
  echo "Use passwords containing at least 10 characters."
  exit 1
fi

indra_session_secret=$(openssl rand -hex 48)
indra_database_password=$(openssl rand -hex 32)

indra_digest() {
  printf "password:%s:%s" "$1" "$2" \
    | openssl dgst -sha256 -hmac "$indra_session_secret" -binary \
    | openssl base64 -A \
    | tr "+/" "-_" \
    | tr -d "="
}

indra_admin_digest=$(indra_digest admin "$indra_admin_password")
indra_user_digest=$(indra_digest user "$indra_user_password")

{
  printf "INTERNAL_HOST=%s\n" "$indra_internal_host"
  printf "POSTGRES_DB=indra_vehicle_prices\n"
  printf "POSTGRES_USER=indra_app\n"
  printf "POSTGRES_PASSWORD=%s\n" "$indra_database_password"
  printf "DATABASE_URL=postgresql://indra_app:%s@database:5432/indra_vehicle_prices\n" "$indra_database_password"
  printf "DATABASE_POOL_SIZE=10\n"
  printf "ADMIN_USERNAME=%s\n" "$indra_admin_username"
  printf "ADMIN_PASSWORD_DIGEST=%s\n" "$indra_admin_digest"
  printf "USER_USERNAME=%s\n" "$indra_user_username"
  printf "USER_PASSWORD_DIGEST=%s\n" "$indra_user_digest"
  printf "SESSION_SECRET=%s\n" "$indra_session_secret"
} > .env

unset indra_admin_password indra_admin_password_confirmation
unset indra_user_password indra_user_password_confirmation

mkdir -p nginx/certs backups
chmod 700 nginx/certs backups

if [ ! -f nginx/certs/fullchain.pem ] || [ ! -f nginx/certs/privkey.pem ]; then
  openssl req \
    -x509 \
    -nodes \
    -newkey rsa:2048 \
    -sha256 \
    -days 825 \
    -subj "/CN=$indra_internal_host" \
    -addext "subjectAltName=DNS:$indra_internal_host" \
    -keyout nginx/certs/privkey.pem \
    -out nginx/certs/fullchain.pem >/dev/null 2>&1
  chmod 600 nginx/certs/privkey.pem
  chmod 644 nginx/certs/fullchain.pem
  echo "A temporary self-signed HTTPS certificate was created."
  echo "Replace it with your company certificate before normal employee use."
fi

echo "Secure server configuration created in .env."
echo "Next: run ./scripts/deploy.sh"

trap - EXIT HUP INT TERM
