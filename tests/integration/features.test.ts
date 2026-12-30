import { and, eq, like } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createAsset, listAssets, markAssetReviewed } from "@/server/data/assets";
import { deleteUserData, exportUserData } from "@/server/data/account";
import { listActivity } from "@/server/data/activity";
import { recordCheckin } from "@/server/data/checkins";
import { answerInvite, getInvite, inviteTrustee } from "@/server/data/invites";
import { createLetter, getLetter, listLetters, updateLetter } from "@/server/data/letters";
import { getProfile, setPause } from "@/server/data/profiles";
import { decideReleaseRequest, getInventoryForBeneficiary, resolveReleaseToken, submitAnswers, submitEvidence } from "@/server/data/releases";
import { createTrustee, deleteTrustee, listTrustees, updateTrustee } from "@/server/data/trustees";
import { getWishes, saveWishes } from "@/server/data/wishes";
import { letters, profiles, releaseRequests, reminderLog, trustees, wishes } from "@/server/db/schema";
import { resendReleaseLinks } from "@/server/engine/release";
import { processProfile, runTick } from "@/server/engine/tick";
import { setMessagingForTesting } from "@/server/messaging";
import type { Messaging } from "@/server/messaging/types";
import { createTestDb, createUser, PDF_BYTES, PNG_BYTES, type TestContext } from "../helpers/db";

const DAY = 86400_000;
const T0 = new Date("2026-01-01T08:00:00Z");
const at = (d: number, h = 0) => new Date(T0.getTime() + d * DAY + h * 3600_000);

let ctx: TestContext;
let working: Messaging;
beforeAll(async () => {
  ctx = await createTestDb();
  working = { email: ctx.outbox, sms: ctx.outbox, whatsapp: ctx.outbox };
});
afterEach(() => setMessagingForTesting(working));
afterAll(async () => ctx.close());

const down: Messaging = {
  email: { name: "down", sendEmail: async () => Promise.reject(new Error("provider down")) },
  sms: null,
  whatsapp: null,
};

const person = (name: string, role: "beneficiary" | "verifier" | "both" = "both") => ({
  fullName: name,
  relationship: "Sister",
  phone: "+2348031111111",
  email: `${name.split(" ")[0]!.toLowerCase()}@example.com`,
  role,
});

const tokenFrom = (kind: "release" | "invite", to: string) => {
  const msg = [...ctx.outbox.outbox].reverse().find((m) => m.to === to && m.text.includes(`/${kind}/`));
  const t = msg?.text.match(new RegExp(`/${kind}/([A-Za-z0-9_-]+)`))?.[1];
  if (!t) throw new Error(`no ${kind} link for ${to}`);
  return t;
};

async function until(userId: string, days: number, from = 0) {
  for (let d = from; d <= days; d++) await runTick({ now: at(d), userId });
}

describe("when messages can't be delivered", () => {
  it("retries a failed reminder on the next tick and sends it once", async () => {
    const u = await createUser(ctx, { createdAt: T0, name: "Kemi Ade" });
    setMessagingForTesting(down);
    await runTick({ now: at(90), userId: u.id });
    const row = async () => (await ctx.db.select().from(reminderLog).where(and(eq(reminderLog.userId, u.id), eq(reminderLog.stage, "reminder_d0"))))[0]!;
    expect((await row()).status).toBe("failed");
    expect((await getProfile(u.id))!.nextReminderAt!.getTime()).toBeLessThanOrEqual(at(90, 1).getTime());

    setMessagingForTesting(working);
    const before = ctx.outbox.outbox.length;
    await runTick({ now: at(90, 1), userId: u.id });
    expect((await row()).status).toBe("sent");
    await runTick({ now: at(90, 2), userId: u.id });
    expect(ctx.outbox.outbox.slice(before).filter((m) => m.to === u.email)).toHaveLength(1);
  });

  it("a release opened during an outage still reaches everyone once messages work again", async () => {
    const u = await createUser(ctx, { createdAt: T0, name: "Bola Eze", plan: "family" });
    await createTrustee(u.id, "family", person("Sade Eze"));
    await until(u.id, 119, 90);
    setMessagingForTesting(down);
    await runTick({ now: at(120), userId: u.id });
    expect((await getProfile(u.id))!.status).toBe("released");
    expect(ctx.outbox.outbox.some((m) => m.to === "sade@example.com" && m.text.includes("/release/"))).toBe(false);

    setMessagingForTesting(working);
    await runTick({ now: at(121), userId: u.id });
    const token = tokenFrom("release", "sade@example.com");
    expect(await resolveReleaseToken(token, at(121))).not.toBeNull();
    const count = () => ctx.outbox.outbox.filter((m) => m.to === "sade@example.com" && m.text.includes("/release/")).length;
    const sent = count();
    await runTick({ now: at(121, 3), userId: u.id });
    await runTick({ now: at(125), userId: u.id });
    expect(count()).toBe(sent);
  });

  it("renews a link before it runs out, so families are never locked out by the calendar", async () => {
    const u = await createUser(ctx, { createdAt: T0, name: "Ife Cole", plan: "free" });
    await createTrustee(u.id, "free", person("Tayo Cole"));
    await until(u.id, 120, 90);
    const first = tokenFrom("release", "tayo@example.com");
    await runTick({ now: at(149), userId: u.id });
    const second = tokenFrom("release", "tayo@example.com");
    expect(second).not.toBe(first);
    expect(await resolveReleaseToken(second, at(170))).not.toBeNull();
  });
});

describe("a check-in always wins", () => {
  it("over an engine run that started before it", async () => {
    const u = await createUser(ctx, { createdAt: T0, name: "Musa Bello", plan: "family" });
    await createTrustee(u.id, "family", person("Halima Bello"));
    await until(u.id, 119, 90);
    const stale = (await getProfile(u.id))!;
    await recordCheckin(u.id, "app", at(120));
    await processProfile(stale, at(120));
    expect((await getProfile(u.id))!.status).toBe("active");
    const [t] = await ctx.db.select().from(trustees).where(eq(trustees.userId, u.id));
    expect(t!.accessTokenHash).toBeNull();
    const open = await ctx.db.select().from(releaseRequests).where(and(eq(releaseRequests.userId, u.id), eq(releaseRequests.status, "pending")));
    expect(open).toHaveLength(0);
  });
});

describe("travel pause", () => {
  it("holds check-ins until the return date, then carries on as normal", async () => {
    const u = await createUser(ctx, { createdAt: T0, name: "Zainab Musa" });
    await ctx.db.update(profiles).set({ checkinIntervalDays: 30, graceDays: 14 }).where(eq(profiles.userId, u.id));
    await recordCheckin(u.id, "app", at(0));
    await setPause(u.id, at(80));
    const r = await runTick({ now: at(45), userId: u.id });
    expect(r.transitions).toEqual([]);
    expect((await runTick({ now: at(80), userId: u.id })).transitions[0]).toMatchObject({ to: "reminding" });
    await recordCheckin(u.id, "app", at(81));
    expect((await getProfile(u.id))!.nextReminderAt!.getTime()).toBe(at(111).getTime());
  });
});

describe("letters and wishes", () => {
  it("are encrypted, limited on Free, and stay with their owner", async () => {
    const u = await createUser(ctx, { plan: "free" });
    const other = await createUser(ctx, { plan: "family" });
    const id = await createLetter(u.id, "free", { title: "For Ada", body: "I am so proud of you", to: "all" });
    await expect(createLetter(u.id, "free", { title: "Another", body: "x", to: "all" })).rejects.toThrow(/includes 1 letter/);
    const [raw] = await ctx.db.select().from(letters).where(eq(letters.id, id));
    expect(raw!.bodyEncrypted).toMatch(/^v1:/);
    expect(JSON.stringify(raw)).not.toMatch(/proud|Ada/);
    expect(await getLetter(other.id, id)).toBeNull();
    await expect(updateLetter(other.id, id, { title: "Mine now", body: "x", to: "all" })).rejects.toThrow(/could not be found/);
    await expect(updateLetter(u.id, id, { title: "Card", body: "4111 1111 1111 1111", to: "all" })).rejects.toThrow(/card number/);

    await saveWishes(u.id, { service: "A simple service", papers: "Brown envelope" });
    expect(await getWishes(u.id)).toMatchObject({ service: "A simple service", papers: "Brown envelope", care: "" });
    const [w] = await ctx.db.select().from(wishes).where(eq(wishes.userId, u.id));
    expect(w!.contentEncrypted).not.toContain("envelope");
    await expect(saveWishes(u.id, { papers: "my BVN is 22123456789" })).rejects.toThrow(/BVN/);
  });

  it("can only be left to the owner's own beneficiaries, and removing one never shares it wider", async () => {
    const u = await createUser(ctx, { plan: "family" });
    const other = await createUser(ctx, { plan: "family" });
    const ben = await createTrustee(u.id, "family", person("Ada Obi", "beneficiary"));
    const ver = await createTrustee(u.id, "family", person("Uche Obi", "verifier"));
    const stranger = await createTrustee(other.id, "family", person("Eve Obi", "beneficiary"));
    for (const to of [ver, stranger, "nonsense"]) await expect(createLetter(u.id, "family", { title: "T", body: "B", to })).rejects.toThrow(/who this letter is for/);
    await createLetter(u.id, "family", { title: "T", body: "B", to: ben });
    await deleteTrustee(u.id, ben);
    expect((await listLetters(u.id))[0]!.to).toBeNull();
  });

  it("reach the right people only after approval; the link then stays open for months", async () => {
    const u = await createUser(ctx, { createdAt: T0, name: "Grace Umeh", plan: "family" });
    const ada = await createTrustee(u.id, "family", person("Adaobi Umeh", "beneficiary"));
    const obi = await createTrustee(u.id, "family", person("Obinna Umeh", "beneficiary"));
    await createLetter(u.id, "family", { title: "Only for Adaobi", body: "My first born", to: ada });
    await createLetter(u.id, "family", { title: "For everyone", body: "Look after each other", to: "all" });
    await saveWishes(u.id, { restingPlace: "Home, in Nnewi" });
    await until(u.id, 120, 90);
    const tAda = tokenFrom("release", "adaobi@example.com");
    const tObi = tokenFrom("release", "obinna@example.com");
    const admin = await createUser(ctx, { name: "Admin", email: "admin@example.com" });
    await ctx.db.update(profiles).set({ role: "admin" }).where(eq(profiles.userId, admin.id));
    for (const t of [tAda, tObi]) {
      expect(await submitAnswers(t, [], "", null, at(121))).toEqual({ ok: true });
      await submitEvidence(t, [{ buffer: PNG_BYTES, name: "p.png" }, { buffer: PDF_BYTES, name: "d.pdf" }], null, at(121));
    }
    expect(await getInventoryForBeneficiary(tAda, null, at(121))).toBeNull();
    const told = ctx.outbox.outbox.filter((m) => m.subject?.includes("ready for review")).map((m) => m.to);
    expect(told).toContain("admin@example.com");
    expect(new Set(told).size).toBe(told.length);

    const [req] = await ctx.db.select().from(releaseRequests).where(eq(releaseRequests.userId, u.id));
    await decideReleaseRequest(admin.id, req!.id, true, "Checked the documents", null);
    const forAda = await getInventoryForBeneficiary(tAda, null);
    expect(forAda!.letters.map((l) => [l.title, l.onlyYou])).toEqual([["Only for Adaobi", true], ["For everyone", false]]);
    expect(forAda!.wishes!.restingPlace).toBe("Home, in Nnewi");
    const forObi = await getInventoryForBeneficiary(tObi, null);
    expect(forObi!.letters.map((l) => l.title)).toEqual(["For everyone"]);
    expect(await getInventoryForBeneficiary(tAda, null, new Date(Date.now() + 150 * DAY))).not.toBeNull();

    expect(await resendReleaseLinks(req!.id)).toBe(2);
    expect(await getInventoryForBeneficiary(tAda, null)).toBeNull();
    expect(await getInventoryForBeneficiary(tokenFrom("release", "adaobi@example.com"), null)).not.toBeNull();
    expect(obi).toBeTruthy();
  });
});

describe("asking someone to be a trusted person", () => {
  it("sends a link, records the answer, tells the owner, and never mentions assets", async () => {
    const u = await createUser(ctx, { name: "Femi Ojo", plan: "family" });
    await createAsset(u.id, "family", { category: "land", name: "Plot in Epe" });
    const id = await createTrustee(u.id, "family", person("Dupe Ojo"));
    const owner = (await getProfile(u.id))!;
    await inviteTrustee(owner, id);
    const token = tokenFrom("invite", "dupe@example.com");
    expect(ctx.outbox.outbox.filter((m) => m.to === "dupe@example.com").map((m) => m.text).join()).not.toMatch(/Epe|Plot|asset:/);
    expect(await getInvite(token)).toMatchObject({ ownerName: "Femi Ojo", status: "invited" });
    expect(await getInvite(token, new Date(Date.now() + 31 * DAY))).toBeNull();
    expect(await answerInvite("not-a-real-token-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", true, null)).toBe(false);

    expect(await answerInvite(token, false, null)).toBe(true);
    expect((await listTrustees(u.id))[0]!.inviteStatus).toBe("declined");
    expect(await answerInvite(token, true, null)).toBe(true);
    expect((await listTrustees(u.id))[0]!.inviteStatus).toBe("accepted");
    expect(ctx.outbox.outbox.some((m) => m.to === u.email && m.subject?.includes("Dupe Ojo said yes"))).toBe(true);
    await expect(inviteTrustee(owner, id)).rejects.toThrow(/already said yes/);

    await updateTrustee(u.id, "family", id, { ...person("Dupe Ojo"), email: "someone.else@example.com" });
    expect((await listTrustees(u.id))[0]!.inviteStatus).toBe("none");
    expect(await getInvite(token)).toBeNull();
    expect((await listActivity(u.id)).map((a) => [a.action, a.who])).toContainEqual(["trustee:accepted", "Dupe Ojo"]);
  });

  it("doesn't pretend it was sent, and limits repeats", async () => {
    const u = await createUser(ctx, { name: "Ngozi A", plan: "family" });
    const id = await createTrustee(u.id, "family", person("Chidi A"));
    const owner = (await getProfile(u.id))!;
    setMessagingForTesting(down);
    await expect(inviteTrustee(owner, id)).rejects.toThrow(/couldn't send/);
    expect((await listTrustees(u.id))[0]!.inviteStatus).toBe("none");
    setMessagingForTesting(working);
    await inviteTrustee(owner, id);
    await inviteTrustee(owner, id);
    await expect(inviteTrustee(owner, id)).rejects.toThrow(/tomorrow/);
  });
});

describe("the owner's data", () => {
  it("export includes everything new; deletion removes all of it", async () => {
    const u = await createUser(ctx, { plan: "family" });
    await createLetter(u.id, "family", { title: "Hello", body: "World", to: "all" });
    await saveWishes(u.id, { care: "Ngozi has the children" });
    await createAsset(u.id, "family", { category: "other", name: "Books" });
    const [a] = await listAssets(u.id);
    const other = await createUser(ctx);
    expect(await markAssetReviewed(other.id, a!.id)).toBe(false);
    expect(await markAssetReviewed(u.id, a!.id)).toBe(true);
    const out = await exportUserData(u.id);
    expect(out.letters[0]!.body).toBe("World");
    expect(out.finalWishes.care).toBe("Ngozi has the children");
    expect(JSON.stringify(out)).not.toMatch(/TokenHash/);
    await deleteUserData(u.id);
    expect(await ctx.db.select().from(letters).where(eq(letters.userId, u.id))).toHaveLength(0);
    expect(await ctx.db.select().from(wishes).where(eq(wishes.userId, u.id))).toHaveLength(0);
    expect(await ctx.db.select().from(reminderLog).where(and(eq(reminderLog.userId, u.id), like(reminderLog.stage, "%")))).toHaveLength(0);
  });
});
