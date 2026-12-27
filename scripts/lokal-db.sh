#!/usr/bin/env bash
# Startar en egen Postgres för utveckling och test. Den ligger i .lokal-db/, lyssnar bara på den
# här datorn och rör ingen annan databas. Kräver att Postgres 15 eller senare är installerat.
set -euo pipefail

mapp="$(cd "$(dirname "$0")/.." && pwd)/.lokal-db"
port="${LOKAL_DB_PORT:-54329}"

if ! command -v pg_ctl >/dev/null; then
  for kandidat in /usr/lib/postgresql/*/bin /opt/homebrew/opt/postgresql@*/bin; do
    [ -x "$kandidat/pg_ctl" ] && PATH="$kandidat:$PATH"
  done
fi
command -v pg_ctl >/dev/null || { echo "Hittar inte Postgres. Installera Postgres 15 eller senare." >&2; exit 1; }

# Postgres vägrar köra som root, så i en container används kontot postgres.
kor() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- env PATH="$PATH" "$@"; else "$@"; fi; }

case "${1:-}" in
  start)
    if [ ! -d "$mapp/data" ]; then
      mkdir -p "$mapp"
      [ "$(id -u)" = 0 ] && chown postgres "$mapp"
      kor initdb -D "$mapp/data" -U postgres --auth=trust --encoding=UTF8 --locale=C.UTF-8 >/dev/null
    fi
    if ! kor pg_ctl -D "$mapp/data" status >/dev/null; then
      kor pg_ctl -D "$mapp/data" -w -l "$mapp/logg" \
        -o "-p $port -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start >/dev/null
    fi
    bas="postgresql://postgres@127.0.0.1:$port"
    psql "$bas/postgres" -tAc "select 1 from pg_database where datname = 'markus'" | grep -q 1 ||
      psql "$bas/postgres" -qc 'create database markus'
    echo "Databasen är igång: $bas/markus"
    ;;
  stop)
    [ -d "$mapp/data" ] && kor pg_ctl -D "$mapp/data" -m fast stop >/dev/null
    echo "Databasen är stoppad."
    ;;
  *)
    echo "Använd: $0 start|stop" >&2
    exit 1
    ;;
esac
