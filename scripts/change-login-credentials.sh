#!/usr/bin/env sh
set -eu

umask 077

if [ ! -f .env ]; then
  echo "Configuration is missing. Run ./scripts/configure.sh first."
  exit 1
fi

if ! command -v openssl >/dev/null 2>&1; then
  echo "OpenSSL is required to update the login credentials."
  exit 1
fi

indra_restore_terminal() {
  stty echo 2>/dev/null || true
}
trap indra_restore_terminal EXIT HUP INT TERM

indra_session_secret=$(awk -F= '$1 == "SESSION_SECRET" { print substr($0, index($0, "=") + 1) }' .env)
if [ "${#indra_session_secret}" -lt 32 ]; then
  echo "The existing SESSION_SECRET is missing or invalid."
  exit 1
fi

printf "New administrator username [admin]: "
read -r indra_admin_username
indra_admin_username=${indra_admin_username:-admin}

printf "New view-only username [user]: "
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

printf "New administrator password: "
stty -echo
read -r indra_admin_password
stty echo
printf "\n"

printf "Confirm new administrator password: "
stty -echo
read -r indra_admin_password_confirmation
stty echo
printf "\n"

if [ "$indra_admin_password" != "$indra_admin_password_confirmation" ]; then
  echo "Administrator passwords do not match."
  exit 1
fi

printf "New view-only user password: "
stty -echo
read -r indra_user_password
stty echo
printf "\n"

printf "Confirm new view-only user password: "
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

indra_digest() {
  printf "password:%s:%s" "$1" "$2" \
    | openssl dgst -sha256 -hmac "$indra_session_secret" -binary \
    | openssl base64 -A \
    | tr "+/" "-_" \
    | tr -d "="
}

indra_admin_digest=$(indra_digest admin "$indra_admin_password")
indra_user_digest=$(indra_digest user "$indra_user_password")
indra_new_environment=$(mktemp .env.update.XXXXXX)

awk \
  -v admin_username="$indra_admin_username" \
  -v admin_digest="$indra_admin_digest" \
  -v user_username="$indra_user_username" \
  -v user_digest="$indra_user_digest" '
    /^ADMIN_USERNAME=/ { print "ADMIN_USERNAME=" admin_username; next }
    /^ADMIN_PASSWORD_DIGEST=/ { print "ADMIN_PASSWORD_DIGEST=" admin_digest; next }
    /^USER_USERNAME=/ { print "USER_USERNAME=" user_username; next }
    /^USER_PASSWORD_DIGEST=/ { print "USER_PASSWORD_DIGEST=" user_digest; next }
    { print }
  ' .env > "$indra_new_environment"

chmod 600 "$indra_new_environment"
mv "$indra_new_environment" .env
unset indra_admin_password indra_admin_password_confirmation
unset indra_user_password indra_user_password_confirmation

if command -v docker >/dev/null 2>&1; then
  docker compose up -d --no-deps --force-recreate application
  echo "Login credentials updated and the application container recreated."
else
  echo "Login credentials updated. Recreate the application container to apply them."
fi

trap - EXIT HUP INT TERM
