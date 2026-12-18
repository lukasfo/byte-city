#!/bin/sh
# Sichert die Datenbank einmal am Tag nach /backups.
# Eine Sicherung zählt nur, wenn pg_dump fehlerfrei durchläuft, der Dump vollständig ist und die gz-Datei sich lesen lässt.
# Alte Sicherungen (älter als 14 Tage) werden nur nach einer erfolgreichen Sicherung gelöscht, die letzten 7 bleiben immer liegen.
KEEP_DAYS=14
KEEP_MIN=7
while true; do
  file="/backups/bytecity-$(date +%Y-%m-%d_%H%M).sql.gz"
  # Erst in eine Datei, nicht pg_dump | gzip: In einer Pipe zählt in sh nur, ob gzip geklappt hat
  if pg_dump > "$file.sql.tmp" \
    && tail -n 5 "$file.sql.tmp" | grep -q 'PostgreSQL database dump complete' \
    && gzip -c "$file.sql.tmp" > "$file.tmp" \
    && gzip -t "$file.tmp"; then
    mv "$file.tmp" "$file"
    rm -f "$file.sql.tmp"
    echo "[backup] $file geschrieben ($(du -h "$file" | cut -f1))"
    # Aufräumen: alles außer den neuesten KEEP_MIN, davon nur, was älter als KEEP_DAYS ist
    ls -1 /backups/bytecity-*.sql.gz 2>/dev/null | sort -r | tail -n +$((KEEP_MIN + 1)) | while read -r old; do
      find "$old" -mtime +$KEEP_DAYS -exec rm -f {} \;
    done
  else
    rm -f "$file.sql.tmp" "$file.tmp"
    echo "[backup] FEHLER: Sicherung fehlgeschlagen, alte Sicherungen bleiben unangetastet"
  fi
  sleep 86400
done
