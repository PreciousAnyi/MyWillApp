// Deterministic, fake configuration for tests. No network services are used.
Object.assign(process.env, {
  NODE_ENV: "test",
  APP_URL: "http://localhost:3000",
  DATABASE_URL: "postgres://unused-in-tests",
  NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon-key-xxxxxxxxxxxxxxxx",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-key-xxxxxxxxxxxxxx",
  APP_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  TOKEN_SECRET: "test-token-secret-0123456789abcdef0123456789",
  CRON_SECRET: "test-cron-secret-0123456789abcdef0123456789",
  MESSAGING_MODE: "console",
  STORAGE_DRIVER: "local",
  LOG_LEVEL: "silent",
});
