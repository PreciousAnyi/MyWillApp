/**
 * Writes a ready-to-fill settings file for running everything on your own server.
 *   npm run server-env -- https://your-domain.com [file]
 * All the secrets are random and made here on your machine. Keep a copy somewhere safe:
 * without APP_ENCRYPTION_KEY nobody can ever read the notes, letters or wishes again.
 */
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";

const [appUrl, file = ".env.server.local"] = process.argv.slice(2);
if (!appUrl || !/^https?:\/\/[^/]+$/.test(appUrl)) {
  console.error("Usage: npm run server-env -- https://your-domain.com [file]");
  process.exit(1);
}
if (existsSync(file)) {
  console.error(`${file} already exists. Move it away first, so real keys are never overwritten.`);
  process.exit(1);
}

const hex = (n = 32) => randomBytes(n).toString("hex");
const jwtSecret = hex(40);
const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
const jwt = (role: string) => {
  const now = Math.floor(Date.now() / 1000);
  const head = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ role, iss: "mywillapp", iat: now, exp: now + 10 * 365 * 24 * 3600 })}`;
  return `${head}.${createHmac("sha256", jwtSecret).update(head).digest("base64url")}`;
};

writeFileSync(
  file,
  `# MyWillApp on your own server. Paste into Dokploy > Environment, then fill the blanks.
APP_URL=${appUrl}
DB_PASSWORD=${hex()}
AUTH_JWT_SECRET=${jwtSecret}
ANON_KEY=${jwt("anon")}
SERVICE_ROLE_KEY=${jwt("service_role")}
APP_ENCRYPTION_KEY=${randomBytes(32).toString("base64")}
TOKEN_SECRET=${hex()}
CRON_SECRET=${hex()}
BACKUP_PASSPHRASE=${hex(24)}

# Email (needed)
SUPPORT_EMAIL=
EMAIL_FROM=
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=

# Nightly backup copy in Amazon S3 (strongly recommended; see README)
BACKUP_S3_BUCKET=
BACKUP_S3_REGION=eu-west-1
BACKUP_S3_KEY_ID=
BACKUP_S3_SECRET=

# Google sign-in (optional; turn on once both keys are filled)
GOOGLE_SIGN_IN=false
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# SMS, WhatsApp and payments (optional; each stays "coming soon" until filled)
TERMII_API_KEY=
TERMII_SENDER_ID=MyWillApp
WHATSAPP_ENABLED=false
WHATSAPP_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
PAYSTACK_SECRET_KEY=
PAYSTACK_PLAN_FAMILY_MONTHLY=
PAYSTACK_PLAN_FAMILY_YEARLY=
PAYSTACK_PLAN_LEGACY_MONTHLY=
PAYSTACK_PLAN_LEGACY_YEARLY=
`,
  { mode: 0o600 },
);
console.log(`✓ Wrote ${file}. Fill in the email settings, and keep a private copy.`);
