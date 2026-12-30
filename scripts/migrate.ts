import "./load-env";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { encryptExisting } from "@/server/data/encryptExisting";
import * as schema from "@/server/db/schema";
import type { Db } from "@/server/db";

async function main() {
  const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL (or MIGRATION_DATABASE_URL) first.");
  const client = postgres(url, { max: 1, prepare: false, onnotice: () => undefined });
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  console.log("✓ migrations applied");
  const done = await encryptExisting(drizzle(client, { schema }) as unknown as Db);
  if (done.assets || done.files) {
    // Rewrites the tables, so the old readable values don't linger in the database files.
    await client`vacuum full assets`;
    await client`vacuum full files`;
  }
  console.log(`✓ encrypted ${done.assets} assets and ${done.files} files from before${done.failed ? `, ${done.failed} FAILED` : ""}`);
  await client.end();
}

main().catch((e) => {
  console.error("Migration failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
