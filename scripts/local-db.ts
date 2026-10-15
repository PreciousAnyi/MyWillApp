/**
 * DEV ONLY. A real Postgres (PGlite) on 127.0.0.1:54329 with no Docker and no Supabase,
 * persisted in ./data/pglite. Good for running migrations, the engine, `simulate`,
 * `/api/health` and the test-style flows locally.
 *
 *   npm run db:local
 *   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:54329/postgres
 *
 * It includes a tiny stand-in for Supabase's auth.users / auth.sessions tables so
 * the foreign keys work. Real sign-up/login still needs a Supabase project.
 */
import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const PORT = Number(process.env.LOCAL_DB_PORT ?? 54329);
const DIR = process.env.LOCAL_DB_DIR ?? "./data/pglite";

async function main() {
  mkdirSync(DIR, { recursive: true });
  const db = await PGlite.create(DIR);
  await db.exec(`
    create schema if not exists auth;
    create table if not exists auth.users (id uuid primary key, email text);
    create table if not exists auth.sessions (
      id uuid primary key default gen_random_uuid(),
      user_id uuid references auth.users(id) on delete cascade,
      created_at timestamptz default now(), updated_at timestamptz, user_agent text);
  `);
  const server = new PGLiteSocketServer({ db, port: PORT, host: "127.0.0.1", maxConnections: 20 });
  await server.start();
  console.log(`Local Postgres (PGlite) ready: postgres://postgres:postgres@127.0.0.1:${PORT}/postgres`);
  console.log(`Data directory: ${DIR}. Press Ctrl+C to stop.`);
  const stop = async () => {
    await server.stop();
    await db.close();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
