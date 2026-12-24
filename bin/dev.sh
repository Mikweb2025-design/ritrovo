#!/usr/bin/env bash
# Copies the working tree into a throwaway test container: bin/dev.sh [container]
set -euo pipefail
cd "$(dirname "$0")/.."
C="${1:-nc-roundtable}"
COPYFILE_DISABLE=1 tar --no-mac-metadata --no-xattrs -cf - appinfo lib js css img templates l10n | docker exec -i "$C" sh -c 'mkdir -p /var/www/html/custom_apps/roundtable && cd /var/www/html/custom_apps/roundtable && rm -rf appinfo lib js css img templates l10n && tar xf - 2>/dev/null; chown -R www-data /var/www/html/custom_apps/roundtable'
docker exec "$C" apachectl -k graceful >/dev/null 2>&1 || true # forget the old code at once
