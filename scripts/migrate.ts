/**
 * Applies SQL migrations in ./drizzle. Usage: npm run db:migrate
 * Uses MIGRATION_DATABASE_URL if set (Supabase direct/session connection, port 5432),
 * otherwise DATABASE_URL.
 */
import "./load-env";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

async function main() {
  const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL (or MIGRATION_DATABASE_URL) first.");
  const client = postgres(url, { max: 1, prepare: false, onnotice: () => undefined });
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  console.log("✓ migrations applied");
  await client.end();
}

main().catch((e) => {
  console.error("Migration failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
