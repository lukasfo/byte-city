#!/bin/sh
# Nur aus dem Experiment-Branch starten. Eigene Datenbank, eigenes lokales
# Image, nur Loopback. Ohne Backup-Container, damit ./backups unberührt bleibt.
set -eu
cd "$(dirname "$0")/.."
project=byte-city-ki-test
settings=.env.ki-test
if [ ! -e "$settings" ]; then
  umask 077
  password=$(openssl rand -hex 32)
  (set -C; printf 'POSTGRES_PASSWORD=%s\n' "$password" > "$settings")
fi
unset POSTGRES_PASSWORD
export POSTGRES_USER=bytecity POSTGRES_DB=bytecity
export APP_BIND=127.0.0.1 APP_PORT=8082 TEST_TOOLS=1 COOKIE_SECURE=0
export BC_TAG=ki-test-local ANTHROPIC_API_KEY='' APP_VERSION=ki-test
compose_test() {
  docker compose -p "$project" --env-file "$settings" -f docker-compose.yml "$@"
}
case "${1:-up}" in
  up) compose_test up -d --build app ;;
  stop) compose_test stop ;;
  *) echo 'Aufruf: sh deploy/ki-test.sh [up|stop]' >&2; exit 2 ;;
esac
