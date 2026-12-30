#!/bin/sh
# Nightly encrypted backup of the database and uploaded files. Keeps the last 14 on this server,
# and sends a copy to S3 when BACKUP_S3_BUCKET is set.
#   docker compose exec backup backup.sh        make one now, and copy it
#   docker compose exec backup backup.sh copy   only send the newest one again
set -eu
umask 077

# Shown by /api/health, so a backup that quietly stops gets noticed.
beat() {
  psql -qX -v ON_ERROR_STOP=1 -v id="$1" >/dev/null <<'SQL' || echo "could not record $1" >&2
insert into public.system_heartbeat (id, last_tick_at) values (:'id', now())
on conflict (id) do update set last_tick_at = excluded.last_tick_at;
SQL
}

make() {
  stamp=$(date -u +%Y-%m-%dT%H%M)
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  pg_dump --format=custom --no-owner --file="$work/db.dump"
  pg_restore --list "$work/db.dump" >/dev/null
  tar -C /data/uploads -cf "$work/uploads.tar" .
  tar -C "$work" -czf "$work/all.tgz" db.dump uploads.tar
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -in "$work/all.tgz" -out "/backups/.partial"
  mv /backups/.partial "/backups/mywillapp-$stamp.tgz.enc"
  ls -1t /backups/mywillapp-*.tgz.enc | tail -n +15 | while read -r old; do rm -f "$old"; done
  echo "backup saved: mywillapp-$stamp.tgz.enc ($(ls -1 /backups/mywillapp-*.tgz.enc | wc -l) kept)"
  beat backup
}

copy() {
  [ -n "${BACKUP_S3_BUCKET:-}" ] || { echo "no off-server copy: BACKUP_S3_BUCKET is not set"; return 0; }
  : "${BACKUP_S3_REGION:?}" "${BACKUP_S3_KEY_ID:?}" "${BACKUP_S3_SECRET:?}"
  newest=$(ls -1t /backups/mywillapp-*.tgz.enc | head -n 1)
  name=$(basename "$newest")
  # The key goes in through stdin, so it never shows in the process list.
  printf 'user = "%s:%s"\n' "$BACKUP_S3_KEY_ID" "$BACKUP_S3_SECRET" |
    curl -K - -sS --fail-with-body --connect-timeout 20 --max-time 3600 --retry 3 -o /dev/stderr \
      --aws-sigv4 "aws:amz:$BACKUP_S3_REGION:s3" -T "$newest" \
      "${BACKUP_S3_ENDPOINT:-https://s3.$BACKUP_S3_REGION.amazonaws.com}/$BACKUP_S3_BUCKET/backups/$name"
  echo "copied off the server: $name"
  beat backup-copy
}

case "${1:-}" in
  loop)
    # Each step is its own process: "set -e" is ignored inside anything followed by ||.
    while true; do
      until "$0" make; do echo "BACKUP FAILED, trying again in an hour" >&2; sleep 3600; done
      tries=0
      until "$0" copy; do
        tries=$((tries + 1))
        [ "$tries" -lt 12 ] || break
        echo "COPY TO S3 FAILED, trying again in an hour" >&2
        sleep 3600
      done
      # Next one at 02:30 UTC
      now=$(date -u +%s)
      next=$(((now / 86400) * 86400 + 9000))
      [ "$next" -gt "$now" ] || next=$((next + 86400))
      sleep $((next - now))
    done
    ;;
  make) make ;;
  copy) copy ;;
  "") "$0" make && "$0" copy ;;
  *) echo "Usage: backup.sh [make|copy|loop]" >&2; exit 1 ;;
esac
