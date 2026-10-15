import { z } from "zod";

const base64Key = z
  .string()
  .refine((v) => {
    try {
      return Buffer.from(v, "base64").length === 32;
    } catch {
      return false;
    }
  }, "must be 32 random bytes, base64 encoded (openssl rand -base64 32)");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.url(),
  DATABASE_URL: z.string().min(1),

  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),

  APP_ENCRYPTION_KEY: base64Key,
  /** Secret used to HMAC one-time tokens (check-in and release links). */
  TOKEN_SECRET: z.string().min(32),
  CRON_SECRET: z.string().min(32),

  SUPPORT_EMAIL: z.email().default("support@mywillapp.com"),
  EMAIL_FROM: z.string().default("MyWillApp <no-reply@mywillapp.com>"),

  /** "console" logs messages instead of sending. Defaults to console outside production. */
  MESSAGING_MODE: z.enum(["console", "live"]).optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),

  TERMII_API_KEY: z.string().optional(),
  TERMII_SENDER_ID: z.string().default("MyWillApp"),
  WHATSAPP_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),

  STORAGE_DRIVER: z.enum(["supabase", "local"]).default("supabase"),
  STORAGE_BUCKET: z.string().default("mywillapp-private"),
  UPLOAD_DIR: z.string().default("./data/uploads"),

  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/**
 * Validated server environment. Throws a readable error listing every missing
 * or invalid variable. Called at boot from src/instrumentation.ts so the server
 * fails fast, and lazily everywhere else.
 */
export function getEnv(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`MyWillApp: invalid environment configuration:\n${lines.join("\n")}\nSee .env.example.`);
  }
  cached = parsed.data;
  return cached;
}

export function resetEnvCacheForTesting() {
  cached = undefined;
}

export function messagingMode(env: Env = getEnv()): "console" | "live" {
  return env.MESSAGING_MODE ?? (env.NODE_ENV === "production" ? "live" : "console");
}
