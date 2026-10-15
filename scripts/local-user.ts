/**
 * DEV ONLY, for `npm run db:local`. Creates a demo owner (with assets, three trusted
 * people and security questions) directly in the local database, without Supabase,
 * so you can try the engine:  npm run simulate -- <printed id> 125
 */
import "./load-env";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { createAsset } from "../src/server/data/assets";
import { ensureProfile } from "../src/server/data/profiles";
import { setQuestions } from "../src/server/data/securityQuestions";
import { createTrustee } from "../src/server/data/trustees";
import { getDb } from "../src/server/db";
import { profiles } from "../src/server/db/schema";

async function main() {
  if (!/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL ?? "")) {
    throw new Error("local-user only runs against a local DATABASE_URL.");
  }
  const id = randomUUID();
  const email = `demo+${id.slice(0, 6)}@mywillapp.test`;
  await getDb().execute(sql`insert into auth.users (id, email) values (${id}, ${email})`);
  await ensureProfile({ userId: id, email, fullName: "Adaeze Okafor", disclaimerAcceptedAt: new Date().toISOString() });
  await getDb().update(profiles).set({ plan: "family", phone: "+2348031234567", channels: ["email", "sms"] }).where(eq(profiles.userId, id));
  await createAsset(id, "family", { category: "bank_account", name: "GTBank savings", institution: "GTBank", identifierHint: "ends 4821", estimatedValueNgn: 1850000, notes: "Allen Avenue branch, ask for Mrs Bello." });
  await createAsset(id, "family", { category: "land", name: "Plot in Nnewi", location: "Umudim, Nnewi", notes: "Survey plan is with Uncle Obi." });
  await createTrustee(id, "family", { fullName: "Emeka Okafor", relationship: "Husband", phone: "+2348031111111", email: "emeka@mywillapp.test", role: "both" });
  await createTrustee(id, "family", { fullName: "Ngozi Eze", relationship: "Sister", phone: "+2348032222222", email: "ngozi@mywillapp.test", role: "verifier" });
  await createTrustee(id, "family", { fullName: "Chiamaka Okafor", relationship: "Daughter", phone: "+2348033333333", email: "chiamaka@mywillapp.test", role: "beneficiary" });
  await setQuestions(id, {
    items: [
      { question: "What was the name of your primary school?", answer: "Command Children School" },
      { question: "Who was your favourite teacher?", answer: "Mrs Adeyemi" },
      { question: "What is the name of your hometown or village?", answer: "Nnewi" },
    ],
    passphrase: "pepper soup on sunday",
  });
  console.log(id);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
