import { randomUUID } from "node:crypto";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { setDbForTesting, type Db } from "@/server/db";
import * as schema from "@/server/db/schema";
import { ensureProfile } from "@/server/data/profiles";
import { setMessagingForTesting } from "@/server/messaging";
import { ConsoleProvider } from "@/server/messaging/console";
import { setStorageForTesting } from "@/server/storage";
import { MemoryStorageProvider } from "@/server/storage/local";

export interface TestContext {
  db: Db;
  pg: PGlite;
  outbox: ConsoleProvider;
  storage: MemoryStorageProvider;
  close: () => Promise<void>;
}

/**
 * A real Postgres (PGlite, in-memory) with the production migrations applied
 * and a minimal stand-in for Supabase's auth.users / auth.sessions tables.
 */
export async function createTestDb(): Promise<TestContext> {
  const pg = new PGlite();
  await pg.exec(`
    create schema if not exists auth;
    create table auth.users (id uuid primary key, email text);
    create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade,
      created_at timestamptz default now(), updated_at timestamptz, user_agent text);
  `);
  const db = drizzle(pg, { schema }) as unknown as Db;
  await migrate(drizzle(pg), { migrationsFolder: path.resolve(__dirname, "../../drizzle") });
  setDbForTesting(db);
  const outbox = new ConsoleProvider(true);
  setMessagingForTesting({ email: outbox, sms: outbox, whatsapp: outbox });
  const storage = new MemoryStorageProvider();
  setStorageForTesting(storage);
  return {
    db,
    pg,
    outbox,
    storage,
    close: async () => {
      setDbForTesting(undefined);
      await pg.close();
    },
  };
}

export async function createUser(
  ctx: TestContext,
  opts: { email?: string; name?: string; plan?: "free" | "family" | "legacy"; createdAt?: Date; phone?: string } = {},
) {
  const id = randomUUID();
  const email = opts.email ?? `${id.slice(0, 8)}@example.com`;
  await ctx.pg.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
  await ensureProfile({ userId: id, email, fullName: opts.name ?? "Test User", disclaimerAcceptedAt: new Date().toISOString() });
  const { eq } = await import("drizzle-orm");
  const set: Partial<typeof schema.profiles.$inferInsert> = {};
  if (opts.plan) set.plan = opts.plan;
  if (opts.phone) set.phone = opts.phone;
  if (opts.createdAt) {
    set.createdAt = opts.createdAt;
    set.lastCheckinAt = opts.createdAt;
    set.nextReminderAt = null;
  }
  if (Object.keys(set).length) await ctx.db.update(schema.profiles).set(set).where(eq(schema.profiles.userId, id));
  return { id, email };
}

/** A tiny but real PNG / PDF for upload tests. */
export const PNG_BYTES = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082",
  "hex",
);
export const PDF_BYTES = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
