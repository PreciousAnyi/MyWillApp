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
  /** Own server only: where the sign-in service listens inside the private network. */
  AUTH_INTERNAL_URL: z.url().optional(),

  APP_ENCRYPTION_KEY: base64Key,
  TOKEN_SECRET: z.string().min(32),
  CRON_SECRET: z.string().min(32),

  SUPPORT_EMAIL: z.email().default("support@mywillapp.test"),
  EMAIL_FROM: z.string().default("MyWillApp <no-reply@mywillapp.test>"),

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
  WHATSAPP_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_API_VERSION: z.string().regex(/^v\d+\.\d+$/).default("v23.0"),
  WHATSAPP_TEMPLATE_LANG: z.string().default("en"),

  /** The key opens payments; until then upgrading joins the waitlist. Plan codes are optional: plans are made by themselves. */
  PAYSTACK_SECRET_KEY: z.string().optional(),
  PAYSTACK_PLAN_FAMILY_MONTHLY: z.string().optional(),
  PAYSTACK_PLAN_FAMILY_YEARLY: z.string().optional(),
  PAYSTACK_PLAN_LEGACY_MONTHLY: z.string().optional(),
  PAYSTACK_PLAN_LEGACY_YEARLY: z.string().optional(),

  STORAGE_DRIVER: z.enum(["supabase", "local"]).default("supabase"),
  STORAGE_BUCKET: z.string().default("mywillapp-private"),
  UPLOAD_DIR: z.string().default("./data/uploads"),

  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function getEnv(): Env {
  if (cached) return cached;
  // A variable left blank in a hosting dashboard means "not set".
  const parsed = schema.safeParse(Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== "")));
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
