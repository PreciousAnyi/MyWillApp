# MyWillApp

A private notebook of what you own and where it is. MyWillApp checks in with you, and if you stop answering, it helps the people you trust find it.

It is not a legal will and does not replace one.

## How it works

1. You record your assets, letters and final wishes, and choose trusted people.
2. We check in with you. One tap says you're okay.
3. After enough missed check-ins, and a grace period, your trusted people get private links.
4. They answer your security questions and upload documents. A person reviews every request.
5. Only then do they see what you left to each of them. A check-in from you cancels everything, at any point.

## Built with

Next.js, React, TypeScript, Tailwind, Postgres with Drizzle, Supabase Auth, Paystack, Termii (SMS) and WhatsApp Cloud API.

## Security

- Asset details, notes, letters, wishes and uploaded documents (and their names) are encrypted with AES-256-GCM before they are stored. Names and contact details of the owner and their trusted people are not.
- Security answers are stored as Argon2id hashes. Links are stored only as hashes.
- Optional two-step sign-in, checked on the server for every page and action.
- PINs, card numbers, BVN and NIN are refused.
- A plain web app on purpose: no install, no icon and nothing stored on the phone, so a stolen phone gives nothing away.
- Signs out after 10 minutes unused, hides amounts until asked, and has a quick exit.
- Every sensitive action is written to an audit log.

This is encryption on the server, not end to end.

## Run it on your computer

```bash
npm install
cp .env.example .env.local   # fill it in
npm run db:migrate
npm run dev
npm run seed                 # made-up sample data
```

## Checks

```bash
npm run typecheck && npm run lint && npm test
```

## Run it on your own server

`docker-compose.yml` runs the app, the hourly worker, sign-in, Postgres and nightly encrypted backups.

```bash
npm run server-env -- https://your-domain.com
```

This writes a settings file with fresh random keys. Fill in the email settings, paste it into your server's environment, and deploy. **Keep a private copy**: without `APP_ENCRYPTION_KEY` nobody can read the encrypted notes again.

Backups are made nightly, encrypted, and the last 14 are kept in the `backups` volume. Set the `BACKUP_S3_*` values to also send each one to Amazon S3, so losing the server doesn't mean losing the data. Use a bucket with versioning on, a rule that deletes old files after 30 days, and a key that can only do `s3:PutObject` on `backups/*`, so a break-in can't wipe the copies. `deploy/aws-backup-setup.sh` sets all of that up.

`/api/health` turns unhealthy when a backup or its copy is more than two days late. To put a backup back, see `deploy/restore.sh`.

### Google sign-in and payments

Both are optional.

- **Google:** set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_SIGN_IN=true`, and add `https://your-domain.com/auth/v1/callback` to the client's authorised redirect addresses.
- **Payments:** set `PAYSTACK_SECRET_KEY`. The four plans are made in Paystack by themselves. The Paystack account can be shared with another product: the hourly worker asks Paystack about renewals and cancellations, so no webhook is needed. With a test key (`sk_test_`) the whole flow works but only takes test cards.

SMS and WhatsApp show as "coming soon" until their keys are set. Everything goes by email.

## Run it on Vercel

Set the variables in `.env.example`, using a Supabase project for the database, sign-in and files. Then run `supabase/cron.sql` in Supabase so check-ins run every hour.

## Looking after it

| Command | What it does |
| --- | --- |
| `npm run make-admin -- you@example.com` | Lets someone review requests |
| `npm run reset-two-step -- them@example.com` | Turns off two-step sign-in for someone who lost their phone, after you've checked who they are |

`/api/health` answers 503 if the database is down or check-ins haven't run for three hours. Point an uptime monitor at it.
