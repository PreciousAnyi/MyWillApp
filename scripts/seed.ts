/**
 * DEV ONLY. Creates a confirmed demo user with sample assets, trustees and questions.
 * Usage: npm run seed      (login: demo@mywillapp.test / "jollof rice on sunday")
 */
import "./load-env";
import { eq, inArray } from "drizzle-orm";
import { getSupabaseAdmin } from "../src/server/auth/admin";
import { createAsset } from "../src/server/data/assets";
import { createLetter } from "../src/server/data/letters";
import { ensureProfile } from "../src/server/data/profiles";
import { setQuestions } from "../src/server/data/securityQuestions";
import { saveWishes } from "../src/server/data/wishes";
import { createTrustee } from "../src/server/data/trustees";
import { getDb } from "../src/server/db";
import { profiles, trustees } from "../src/server/db/schema";

const EMAIL = "demo@mywillapp.test";
const PASSWORD = "jollof rice on sunday";

async function main() {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
    throw new Error("Refusing to seed a production environment.");
  }
  const admin = getSupabaseAdmin();
  const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
  let user = list?.users.find((u) => u.email === EMAIL);
  if (!user) {
    const { data, error } = await admin.auth.admin.createUser({
      email: EMAIL,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: "Adaeze Okafor", disclaimer_accepted_at: new Date().toISOString() },
    });
    if (error) throw error;
    user = data.user;
  } else {
    console.log("Demo user exists; adding sample data again is skipped.");
    process.exit(0);
  }
  const userId = user.id;
  await ensureProfile({ userId, email: EMAIL, fullName: "Adaeze Okafor", disclaimerAcceptedAt: new Date().toISOString() });
  await getDb().update(profiles).set({ plan: "family", phone: "+2348031234567", channels: ["email", "sms"] }).where(eq(profiles.userId, userId));

  const assets = [
    { category: "bank_account", name: "GTBank savings", institution: "Guaranty Trust Bank", identifierHint: "Savings, ends 4821, Allen Avenue branch", estimatedValueNgn: 1850000, notes: "Go to the Allen Avenue branch with the letter of administration. Ask for the account officer, Mrs Bello." },
    { category: "fintech_wallet", name: "Opay wallet", institution: "Opay", identifierHint: "Linked to phone number 0803…, ends 4567", estimatedValueNgn: 120000, notes: "Contact Opay support with my phone line and ID." },
    { category: "mutual_fund", name: "PiggyVest target savings", institution: "PiggyVest", identifierHint: "Target called “Kids school fees”", estimatedValueNgn: 640000, notes: "Email PiggyVest support. They have a next-of-kin process." },
    { category: "investment", name: "Bamboo US stocks", institution: "Bamboo", estimatedValueNgn: 950000, notes: "Mostly Apple and an S&P 500 ETF. Bamboo support handles estates." },
    { category: "land", name: "Plot in Nnewi", location: "Umudim, Nnewi, Anambra", estimatedValueNgn: 7500000, notes: "Survey plan and receipt are with Uncle Obi. The family land committee chairman knows the boundaries." },
    { category: "insurance_pension", name: "Pension (RSA)", institution: "Stanbic IBTC Pensions", identifierHint: "RSA ends 9932", notes: "Next of kin can apply with the death benefit forms at any Stanbic IBTC Pensions office." },
  ] as const;
  for (const a of assets) await createAsset(userId, "family", { ...a });

  const emeka = await createTrustee(userId, "family", { fullName: "Emeka Okafor", relationship: "Husband", phone: "+2348031111111", email: "emeka@mywillapp.test", role: "both" });
  await createTrustee(userId, "family", { fullName: "Ngozi Eze", relationship: "Sister", phone: "+2348032222222", email: "ngozi@mywillapp.test", role: "verifier" });
  const chiamaka = await createTrustee(userId, "family", { fullName: "Chiamaka Okafor", relationship: "Daughter", phone: "+2348033333333", email: "chiamaka@mywillapp.test", role: "beneficiary" });

  await getDb().update(trustees).set({ inviteStatus: "accepted", invitedAt: new Date(), inviteRespondedAt: new Date() }).where(inArray(trustees.id, [emeka, chiamaka]));
  await createLetter(userId, "family", { to: chiamaka, title: "For Chiamaka, on your wedding day", body: "My darling,\n\nIf you're reading this, I'm not beside you today, but I have pictured this day since you were small.\n\nWear the coral beads. They were my mother's, and they are yours now." });
  await createLetter(userId, "family", { to: emeka, title: "Emeka, start here", body: "Take your time. Nothing on this list has to be done this week.\n\nCall Ngozi first. She knows where the land papers are." });
  await createLetter(userId, "family", { to: "all", title: "To all of you", body: "Please eat together every Sunday, even when you're cross with each other." });
  await saveWishes(userId, {
    service: "A simple church service at St Peter's, with plenty of highlife music afterwards.",
    restingPlace: "The family compound in Umudim, beside my father.",
    peopleToTell: "Ngozi, then Uncle Obi. He will tell the village.",
    papers: "Brown envelope in the bedroom wardrobe.",
  });

  await setQuestions(userId, {
    items: [
      { question: "What was the name of your primary school?", answer: "Command Children School" },
      { question: "Who was your favourite teacher?", answer: "Mrs Adeyemi" },
      { question: "What is the name of your hometown or village?", answer: "Nnewi" },
    ],
    passphrase: "pepper soup on sunday",
  });

  console.log(`✓ Seeded demo user ${EMAIL} (password: "${PASSWORD}") with id ${userId}`);
  console.log(`  Try: npm run simulate -- ${userId} 125`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
