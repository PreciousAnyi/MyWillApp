import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAsset, getAsset, updateAsset } from "@/server/data/assets";
import { consumeCheckinToken, createCheckinToken, recordCheckin } from "@/server/data/checkins";
import { setQuestions } from "@/server/data/securityQuestions";
import { createTrustee, deleteTrustee } from "@/server/data/trustees";
import { updateCheckinSettings } from "@/server/data/profiles";
import { profiles } from "@/server/db/schema";
import { rateLimit } from "@/server/ratelimit";
import { rowsOf } from "@/server/ratelimit";
import { createTestDb, createUser, type TestContext } from "../helpers/db";

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestDb();
});
afterAll(async () => ctx.close());

const trustee = (n: number) => ({
  fullName: `Person ${n}`,
  relationship: "Cousin",
  phone: `+234803123456${n}`,
  email: `p${n}@example.com`,
  role: "beneficiary" as const,
});

describe("plan limits (server-enforced)", () => {
  it("free plan: 1 trustee, 1 asset, email required for trustees", async () => {
    const u = await createUser(ctx, { plan: "free" });
    await expect(createTrustee(u.id, "free", { ...trustee(1), email: "" })).rejects.toThrow(/Free plan/);
    await createTrustee(u.id, "free", trustee(1));
    await expect(createTrustee(u.id, "free", trustee(2))).rejects.toThrow(/includes 1 trusted person/);

    await createAsset(u.id, "free", { category: "other", name: "First" });
    await expect(createAsset(u.id, "free", { category: "other", name: "Second" })).rejects.toThrow(/includes 1 asset\./);
  });

  it("per-asset sharing: only the owner's own beneficiaries; deleting the last one leaves the asset shared with nobody", async () => {
    const u = await createUser(ctx, { plan: "family" });
    const other = await createUser(ctx, { plan: "family" });
    const ada = await createTrustee(u.id, "family", trustee(1));
    const verifier = await createTrustee(u.id, "family", { ...trustee(2), role: "verifier" });
    const stranger = await createTrustee(other.id, "family", trustee(3));
    const asset = { category: "fintech_wallet", name: "Opay wallet" } as const;

    const id = await createAsset(u.id, "family", asset, null, { all: false, trusteeIds: [ada] });
    expect((await getAsset(u.id, id))?.sharing).toEqual({ all: false, trusteeIds: [ada] });

    for (const bad of [[], [verifier], [stranger], [ada, stranger]]) {
      await expect(updateAsset(u.id, id, asset, undefined, { all: false, trusteeIds: bad })).rejects.toThrow(/choose at least one/i);
    }
    expect((await getAsset(u.id, id))?.sharing).toEqual({ all: false, trusteeIds: [ada] });

    await deleteTrustee(u.id, ada);
    expect((await getAsset(u.id, id))?.sharing).toEqual({ all: false, trusteeIds: [] });

    await updateAsset(u.id, id, asset, undefined, { all: true });
    expect((await getAsset(u.id, id))?.sharing).toEqual({ all: true });
  });

  it("family plan: 3 trustees, unlimited assets", async () => {
    const u = await createUser(ctx, { plan: "family" });
    for (let i = 1; i <= 3; i++) await createTrustee(u.id, "family", trustee(i));
    await expect(createTrustee(u.id, "family", trustee(4))).rejects.toThrow(/includes 3 trusted people/);
    for (let i = 0; i < 12; i++) await createAsset(u.id, "family", { category: "other", name: `Asset ${i}` });
  });

  it("validates and normalizes trustee phone numbers", async () => {
    const u = await createUser(ctx, { plan: "family" });
    await expect(createTrustee(u.id, "family", { ...trustee(1), phone: "12345" })).rejects.toThrow(/country code/);
    await createTrustee(u.id, "family", { ...trustee(2), phone: "+44 7700 900123" });
    await createTrustee(u.id, "family", { ...trustee(1), phone: "+234 0803 123 4567" });
    const rows = rowsOf<{ phone_e164: string }>(await ctx.db.execute(sql`select phone_e164 from trustees where user_id = ${u.id}`));
    expect(rows.map((r) => r.phone_e164).sort()).toEqual(["+2348031234567", "+447700900123"]);
  });

  it("free plan can't switch on SMS check-ins", async () => {
    const u = await createUser(ctx, { plan: "free" });
    expect(await updateCheckinSettings(u.id, { intervalDays: 30, graceDays: 14, channels: ["sms", "whatsapp"] })).toEqual(["email"]);
  });
});

describe("server rejects secrets even if the client is bypassed", () => {
  it("rejects card numbers and BVN on create and update", async () => {
    const u = await createUser(ctx, { plan: "family" });
    await expect(createAsset(u.id, "family", { category: "bank_account", name: "Zenith", identifierHint: "4111 1111 1111 1111" })).rejects.toThrow(/card number/);
    const id = await createAsset(u.id, "family", { category: "bank_account", name: "Zenith" });
    await expect(updateAsset(u.id, id, { category: "bank_account", name: "Zenith", notes: "my BVN is 22123456789" })).rejects.toThrow(/BVN/);
  });
});

describe("at rest", () => {
  it("stores security answers only as Argon2id hashes, and notes as ciphertext", async () => {
    const u = await createUser(ctx, { plan: "family" });
    await setQuestions(u.id, {
      items: [
        { question: "Primary school?", answer: "Corona School Ikoyi" },
        { question: "Childhood nickname?", answer: "Tobi" },
        { question: "Hometown?", answer: "Abeokuta" },
      ],
      passphrase: "jollof at grandma's",
    });
    await createAsset(u.id, "family", {
      category: "fintech_wallet",
      name: "PiggyVest",
      identifierHint: "phone 0803…, last 4 digits 4821",
      notes: "Savings target is called 'Kids school fees'",
    });

    const q = rowsOf<{ question: string; answer_hash: string; hash_params: unknown }>(
      await ctx.db.execute(sql`select question, answer_hash, hash_params from security_questions where user_id = ${u.id} order by position`),
    );
    console.log("\n[proof] security_questions rows:\n" + q.map((r) => `  ${r.question.padEnd(20)} ${r.answer_hash.slice(0, 60)}...`).join("\n"));
    expect(q).toHaveLength(4);
    for (const r of q) expect(r.answer_hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    const allText = JSON.stringify(q).toLowerCase();
    for (const plain of ["corona", "tobi", "abeokuta", "jollof"]) expect(allText).not.toContain(plain);

    const a = rowsOf<{ identifier_hint_encrypted: string; notes_encrypted: string }>(
      await ctx.db.execute(sql`select identifier_hint_encrypted, notes_encrypted from assets where user_id = ${u.id}`),
    );
    console.log(`[proof] assets.notes_encrypted = ${a[0]?.notes_encrypted}\n`);
    expect(a[0]?.notes_encrypted).toMatch(/^v1:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/);
    expect(a[0]?.notes_encrypted).not.toContain("school");
    expect(a[0]?.identifier_hint_encrypted).not.toContain("4821");
  });
});

describe("check-in links", () => {
  it("are single use, expire after 14 days, and reset the timer", async () => {
    const u = await createUser(ctx, { createdAt: new Date("2026-01-01T00:00:00Z") });
    const now = new Date("2026-04-05T00:00:00Z");
    const token = await createCheckinToken(u.id, "email", now);

    const used = await consumeCheckinToken(token, now);
    expect(used?.userId).toBe(u.id);
    await recordCheckin(u.id, "email_link", now);
    expect(await consumeCheckinToken(token, now)).toBeNull();

    const p = await ctx.db.query.profiles.findFirst({ where: eq(profiles.userId, u.id) });
    expect(p?.lastCheckinAt?.toISOString()).toBe(now.toISOString());
    expect(p?.status).toBe("active");

    const old = await createCheckinToken(u.id, "email", now);
    expect(await consumeCheckinToken(old, new Date(now.getTime() + 15 * 86400_000))).toBeNull();
    expect(await consumeCheckinToken("not-a-real-token")).toBeNull();
  });
});

describe("rate limiting", () => {
  it("allows up to the limit within the window, then blocks", async () => {
    const results = [];
    for (let i = 0; i < 6; i++) results.push((await rateLimit("test:ip:1.2.3.4", 5, 60)).allowed);
    expect(results).toEqual([true, true, true, true, true, false]);
    expect((await rateLimit("test:ip:5.6.7.8", 5, 60)).allowed).toBe(true);
  });
});
