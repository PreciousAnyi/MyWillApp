/**
 * End-to-end escalation against a real Postgres, with an injected clock:
 * reminders -> warning -> release -> wrong answers locked -> 2 trustees verify + evidence
 * -> admin approves -> beneficiary sees inventory. Plus: owner check-in cancels everything.
 */
import { and, asc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAsset } from "@/server/data/assets";
import { recordCheckin } from "@/server/data/checkins";
import {
  decideReleaseRequest,
  getInventoryForBeneficiary,
  resolveReleaseToken,
  stepFor,
  submitAnswers,
  submitEvidence,
} from "@/server/data/releases";
import { setQuestions } from "@/server/data/securityQuestions";
import { createTrustee } from "@/server/data/trustees";
import { auditLog, profiles, releaseRequests, reminderLog } from "@/server/db/schema";
import { runTick } from "@/server/engine/tick";
import { createTestDb, createUser, PDF_BYTES, PNG_BYTES, type TestContext } from "../helpers/db";

const DAY = 86400_000;
const T0 = new Date("2026-01-01T08:00:00Z");
const at = (d: number, h = 0) => new Date(T0.getTime() + d * DAY + h * 3600_000);

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestDb();
});
afterAll(async () => ctx.close());

async function setupOwner(name: string) {
  const owner = await createUser(ctx, { name, plan: "family", createdAt: T0, phone: "+2348030000001" });
  const t1 = await createTrustee(owner.id, "family", { fullName: "Emeka Okafor", relationship: "Brother", phone: "08031111111", email: "emeka@example.com", role: "both" });
  const t2 = await createTrustee(owner.id, "family", { fullName: "Ngozi Okafor", relationship: "Sister", phone: "08032222222", email: "ngozi@example.com", role: "verifier" });
  const t3 = await createTrustee(owner.id, "family", { fullName: "Amaka Okafor", relationship: "Daughter", phone: "08033333333", email: "amaka@example.com", role: "beneficiary" });
  await setQuestions(owner.id, {
    items: [
      { question: "Name of your primary school?", answer: "Command Children School" },
      { question: "Your favourite teacher?", answer: "Mrs Adeyemi" },
      { question: "Hometown?", answer: "Nnewi" },
      { question: "First pet?", answer: "Bingo" },
    ],
    passphrase: "pepper soup sunday",
  });
  await createAsset(owner.id, "family", { category: "bank_account", name: "Savings account", institution: "GTBank", identifierHint: "ends 4821", estimatedValueNgn: 2500000, notes: "Ask the Ikeja branch manager" });
  await createAsset(owner.id, "family", { category: "land", name: "Plot of land", location: "Nnewi, Anambra", notes: "Survey plan with Uncle Obi" });
  // Profile state as created at T0 (createUser set lastCheckinAt = T0).
  await ctx.db.update(profiles).set({ checkinIntervalDays: 90, graceDays: 30, channels: ["email", "sms"] }).where(eq(profiles.userId, owner.id));
  return { owner, trustees: [t1, t2, t3] };
}

function releaseTokenFor(email: string): string {
  const msg = [...ctx.outbox.outbox].reverse().find((m) => m.to === email && /\/release\//.test(m.text));
  const token = msg?.text.match(/\/release\/([A-Za-z0-9_-]+)/)?.[1];
  if (!token) throw new Error(`no release link for ${email}`);
  return token;
}

const RIGHT = ["command children school", "MRS. ADEYEMI", "nnewi", "Bingo"];
const WRONG = ["Kings College", "Mr Bello", "Lagos", "Rex"];

describe("full escalation", () => {
  it("escalates on schedule, releases, verifies, and reveals the inventory read-only after approval", async () => {
    const { owner, trustees } = await setupOwner("Chiamaka Okafor");

    // Run the engine every 6 hours for 125 days, twice per instant to prove idempotency.
    const transitions: string[] = [];
    for (let h = 0; h <= 125 * 24; h += 6) {
      const r1 = await runTick({ now: at(0, h), userId: owner.id });
      const r2 = await runTick({ now: at(0, h), userId: owner.id });
      r1.transitions.forEach((t) => transitions.push(`day ${Math.floor(h / 24)}: ${t.from} -> ${t.to}`));
      expect(r2.actions).toBe(0);
    }
    expect(transitions).toEqual(["day 90: active -> reminding", "day 113: reminding -> warning", "day 120: warning -> released"]);

    const log = await ctx.db
      .select({ stage: reminderLog.stage, channel: reminderLog.channel, recipient: reminderLog.recipient, status: reminderLog.status, sentAt: reminderLog.sentAt })
      .from(reminderLog)
      .where(eq(reminderLog.userId, owner.id))
      .orderBy(asc(reminderLog.createdAt));

    console.log(
      "\n[escalation log]\n" +
        log.map((l) => `  ${l.stage.padEnd(16)} ${l.channel.padEnd(7)} ${l.recipient.slice(0, 16).padEnd(17)} ${l.status}`).join("\n") +
        "\n",
    );

    const ownerEmailStages = log.filter((l) => l.recipient === "owner" && l.channel === "email").map((l) => l.stage);
    expect(ownerEmailStages).toEqual([
      "reminder_d0", "reminder_d3", "reminder_d7", "reminder_d14", "reminder_d21",
      "warning_day_0", "warning_day_1", "warning_day_2", "warning_day_3", "warning_day_4", "warning_day_5", "warning_day_6",
    ]);
    // Family plan with a phone: SMS reminders too.
    expect(log.filter((l) => l.recipient === "owner" && l.channel === "sms").length).toBe(12);
    // One heads-up per trustee (email + sms on family plan) and one release link each.
    expect(log.filter((l) => l.stage === "trustee_warning" && l.channel === "email")).toHaveLength(3);
    expect(log.filter((l) => l.stage === "release" && l.channel === "email")).toHaveLength(3);
    expect(log.every((l) => l.status === "sent")).toBe(true);

    // Trustee heads-up reveals nothing about assets.
    const headsUp = ctx.outbox.outbox.find((m) => m.to === "emeka@example.com" && m.subject?.startsWith("Please check on"));
    expect(headsUp?.text).not.toMatch(/GTBank|Nnewi|land/i);

    const [rr] = await ctx.db.select().from(releaseRequests).where(eq(releaseRequests.userId, owner.id));
    expect(rr?.status).toBe("pending");
    expect(rr?.requiredConfirmations).toBe(2);

    // --- Trustee 1 guesses wrong 5 times: locked for 24h, owner + trustees notified every time.
    const tok1 = releaseTokenFor("emeka@example.com");
    const now = at(121);
    const before = ctx.outbox.outbox.length;
    for (let i = 1; i <= 4; i++) {
      const r = await submitAnswers(tok1, WRONG, "wrong phrase", "10.0.0.1", now);
      expect(r).toMatchObject({ ok: false, reason: "wrong", attemptsLeft: 5 - i });
      expect(JSON.stringify(r)).not.toMatch(/primary|teacher|hometown|pet|question \d/i);
    }
    expect(await submitAnswers(tok1, WRONG, "x", "10.0.0.1", now)).toMatchObject({ ok: false, reason: "locked" });
    // Even the right answers are refused while locked.
    expect(await submitAnswers(tok1, RIGHT, "pepper soup sunday", "10.0.0.1", now)).toMatchObject({ ok: false, reason: "locked" });
    const alerts = ctx.outbox.outbox.slice(before).filter((m) => m.subject?.includes("verification attempt failed"));
    const ownerAddr = await ownerEmail(owner.id);
    expect(alerts.filter((m) => m.to === ownerAddr)).toHaveLength(5);
    expect(alerts.filter((m) => m.to === "ngozi@example.com")).toHaveLength(5);

    // --- Trustee 2 (verifier) and 3 (beneficiary) verify with ≥75% correct + evidence.
    const tok2 = releaseTokenFor("ngozi@example.com");
    const tok3 = releaseTokenFor("amaka@example.com");
    expect(await submitAnswers(tok2, RIGHT, "pepper soup sunday", "10.0.0.2", now)).toEqual({ ok: true });
    // 4/5 correct (one typo) still passes the 75% bar.
    expect(await submitAnswers(tok3, [...RIGHT.slice(0, 3), "Bongo"], "pepper soup sunday", "10.0.0.3", now)).toEqual({ ok: true });

    // Evidence before verification is refused; inventory before approval is refused.
    await expect(submitEvidence(tok1, [{ buffer: PNG_BYTES, name: "p.png" }, { buffer: PDF_BYTES, name: "d.pdf" }], null, now)).rejects.toThrow();
    expect(await getInventoryForBeneficiary(tok3, null, now)).toBeNull();

    expect(await submitEvidence(tok2, [{ buffer: PNG_BYTES, name: "photo.png" }, { buffer: PDF_BYTES, name: "burial-notice.pdf" }], "10.0.0.2", now)).toEqual({ readyForReview: false });
    expect(await submitEvidence(tok3, [{ buffer: PNG_BYTES, name: "photo.png" }, { buffer: PDF_BYTES, name: "obituary.pdf" }], "10.0.0.3", now)).toEqual({ readyForReview: true });
    const ready = await resolveReleaseToken(tok3, now);
    expect(stepFor(ready!, now)).toBe("waiting");

    // --- Admin approves.
    const admin = await createUser(ctx, { name: "Admin" });
    await decideReleaseRequest(admin.id, rr!.id, true, "Burial notice and photo match. Two trustees confirmed.", "10.9.9.9");

    // Beneficiary sees decrypted, read-only inventory; verifier-only and unverified trustees don't.
    const inv = await getInventoryForBeneficiary(tok3, "10.0.0.3", now);
    expect(inv?.assets.map((a) => a.name).sort()).toEqual(["Plot of land", "Savings account"]);
    expect(inv?.assets.find((a) => a.name === "Savings account")?.notes).toBe("Ask the Ikeja branch manager");
    expect(await getInventoryForBeneficiary(tok2, null, now)).toBeNull(); // role: verifier
    expect(await getInventoryForBeneficiary(tok1, null, now)).toBeNull(); // never verified
    expect(trustees).toHaveLength(3);

    // Every step is in the audit log.
    const actions = (await ctx.db.select({ action: auditLog.action }).from(auditLog).where(eq(auditLog.target, `user:${owner.id}`))).map((a) => a.action);
    for (const a of [
      "status:reminding", "status:warning", "status:released", "release:links_sent",
      "release:verify_failed", "release:locked", "release:verified", "release:evidence_submitted",
      "release:approved", "release:inventory_viewed",
    ]) {
      expect(actions).toContain(a);
    }
  });

  it("an owner check-in after release (before approval) cancels the request, revokes links and tells trustees", async () => {
    const { owner } = await setupOwner("Tunde Bakare");
    for (let d = 0; d <= 121; d++) await runTick({ now: at(d), userId: owner.id });
    const tok = releaseTokenFor("amaka@example.com");
    expect(await resolveReleaseToken(tok, at(121))).not.toBeNull();

    await recordCheckin(owner.id, "email_link", at(122));

    expect(await resolveReleaseToken(tok, at(122))).toBeNull();
    const [rr] = await ctx.db.select().from(releaseRequests).where(and(eq(releaseRequests.userId, owner.id)));
    expect(rr?.status).toBe("cancelled");
    const p = await ctx.db.query.profiles.findFirst({ where: eq(profiles.userId, owner.id) });
    expect(p?.status).toBe("active");
    const good = ctx.outbox.outbox.filter((m) => m.subject?.includes("Tunde Bakare has checked in"));
    expect(good.map((m) => m.to).sort()).toEqual(["amaka@example.com", "emeka@example.com", "ngozi@example.com"]);

    // Nothing more happens until the next cycle is due (90 days after the check-in).
    const r = await runTick({ now: at(150), userId: owner.id });
    expect(r.actions).toBe(0);
    const r2 = await runTick({ now: at(122 + 90), userId: owner.id });
    expect(r2.transitions).toEqual([{ userId: owner.id, from: "active", to: "reminding" }]);
  });
});

async function ownerEmail(userId: string) {
  const p = await ctx.db.query.profiles.findFirst({ where: eq(profiles.userId, userId) });
  return p!.email;
}
