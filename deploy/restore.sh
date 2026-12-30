#!/bin/sh
# Puts a backup back, REPLACING the current database and files. Stop the app and worker first.
#   docker compose stop app worker
#   docker compose exec backup restore.sh mywillapp-2027-01-05T0230.tgz.enc
#   docker compose start app worker
# From S3: download the file from the AWS website, put it in the backups volume, then do the same:
#   docker compose cp mywillapp-2027-01-05T0230.tgz.enc backup:/backups/
set -eu
umask 077
file="/backups/$(basename "${1:?Which backup? See: ls /backups}")"
[ -f "$file" ] || { echo "No such backup: $file" >&2; exit 1; }
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$file" -out "$work/all.tgz"
tar -C "$work" -xzf "$work/all.tgz"
pg_restore --list "$work/db.dump" >/dev/null
pg_restore --clean --if-exists --no-owner --single-transaction --dbname="$PGDATABASE" "$work/db.dump"
tar -C /data/uploads -xf "$work/uploads.tar"
echo "restored from $(basename "$file")"
