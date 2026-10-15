import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getEnv } from "@/env";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

let _db: Db | undefined;

/**
 * Lazily-created Drizzle client. On Vercel use Supabase's *transaction pooler*
 * (port 6543); prepared statements are disabled for pooler compatibility.
 */
export function getDb(): Db {
  if (!_db) {
    const client = postgres(getEnv().DATABASE_URL, {
      prepare: false,
      max: process.env.VERCEL ? 1 : 10,
      idle_timeout: 20,
    });
    _db = drizzle(client, { schema }) as unknown as Db;
  }
  return _db;
}

/** Tests inject an in-memory PGlite database here. */
export function setDbForTesting(db: Db | undefined) {
  _db = db;
}

export { schema };
