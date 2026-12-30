#!/bin/sh
# Nightly encrypted backup of the database and uploaded files. Keeps the last 14.
# One-off:  docker compose exec backup backup.sh
set -eu
umask 077

run() {
  stamp=$(date -u +%Y-%m-%dT%H%M)
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  pg_dump --format=custom --no-owner --file="$work/db.dump"
  tar -C /data/uploads -cf "$work/uploads.tar" .
  tar -C "$work" -czf "$work/all.tgz" db.dump uploads.tar
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -in "$work/all.tgz" -out "/backups/.partial"
  mv /backups/.partial "/backups/mywillapp-$stamp.tgz.enc"
  rm -rf "$work"
  trap - EXIT
  ls -1t /backups/mywillapp-*.tgz.enc | tail -n +15 | while read -r old; do rm -f "$old"; done
  echo "backup saved: mywillapp-$stamp.tgz.enc ($(ls -1 /backups/mywillapp-*.tgz.enc | wc -l) kept)"
}

if [ "${1:-}" = "loop" ]; then
  while true; do
    (run) || echo "BACKUP FAILED, trying again in an hour" >&2
    # 02:30 UTC, or an hour from now if tonight's failed
    if [ -n "$(find /backups -name 'mywillapp-*.tgz.enc' -mmin -60 2>/dev/null)" ]; then
      now=$(date -u +%s); next=$(( (now / 86400) * 86400 + 9000 ))
      [ "$next" -le "$now" ] && next=$((next + 86400))
      sleep $((next - now))
    else
      sleep 3600
    fi
  done
else
  run
fi
