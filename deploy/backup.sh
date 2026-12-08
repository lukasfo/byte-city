#!/bin/sh
# Sichert die Datenbank einmal am Tag nach /backups und löscht Sicherungen, die älter als 14 Tage sind.
set -e
while true; do
  file="/backups/bytecity-$(date +%Y-%m-%d_%H%M).sql.gz"
  if pg_dump | gzip > "$file.tmp"; then
    mv "$file.tmp" "$file"
    echo "[backup] $file geschrieben"
  else
    rm -f "$file.tmp"
    echo "[backup] Sicherung fehlgeschlagen"
  fi
  find /backups -name 'bytecity-*.sql.gz' -mtime +14 -delete
  sleep 86400
done
