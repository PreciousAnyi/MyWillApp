/** Support only: turns off two-step sign-in for someone who lost their phone, AFTER you have checked who they are. */
import "./load-env";
import { eq, sql } from "drizzle-orm";
import { audit } from "../src/server/audit";
import { getSupabaseAdmin } from "../src/server/auth/admin";
import { getDb } from "../src/server/db";
import { profiles } from "../src/server/db/schema";

async function main() {
  const email = process.argv[2]?.toLowerCase();
  if (!email?.includes("@")) throw new Error("Usage: npm run reset-two-step -- person@example.com");
  const p = await getDb().query.profiles.findFirst({ where: eq(sql`lower(${profiles.email})`, email) });
  if (!p) throw new Error("No account with that email.");
  const admin = getSupabaseAdmin().auth.admin;
  const { data, error } = await admin.mfa.listFactors({ userId: p.userId });
  if (error) throw error;
  for (const f of data.factors) {
    const { error: e } = await admin.mfa.deleteFactor({ userId: p.userId, id: f.id });
    if (e) throw e;
  }
  await audit("system", "auth:two_step_reset", `user:${p.userId}`);
  console.log(`✓ Two-step sign-in is off for that account (${data.factors.length} removed).`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
