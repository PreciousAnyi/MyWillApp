import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { planFeatures } from "@/config/plans";
import { resetEnvCacheForTesting } from "@/env";
import { POST } from "@/app/api/billing/webhook/route";
import { applyPaymentEvent, cancelPlan, checkPayments, confirmCheckout, endLapsedSubscriptions, getSubscription, periodEnd, startCheckout } from "@/server/billing/subscriptions";
import { getPayments } from "@/server/billing/paystack";
import { getCapabilities } from "@/server/capabilities";
import { createLetter, listLetters } from "@/server/data/letters";
import { getProfile } from "@/server/data/profiles";
import { checkouts, subscriptions } from "@/server/db/schema";
import { createTestDb, createUser, type TestContext } from "../helpers/db";

const SECRET = "unit-test-secret";
const PLANS = {
  PAYSTACK_PLAN_FAMILY_MONTHLY: "PLN_fm",
  PAYSTACK_PLAN_FAMILY_YEARLY: "PLN_fy",
  PAYSTACK_PLAN_LEGACY_MONTHLY: "PLN_lm",
  PAYSTACK_PLAN_LEGACY_YEARLY: "PLN_ly",
};

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestDb();
});
beforeEach(() => {
  Object.assign(process.env, { PAYSTACK_SECRET_KEY: SECRET, ...PLANS });
  resetEnvCacheForTesting();
});
afterEach(() => vi.unstubAllGlobals());
afterAll(async () => {
  for (const k of ["PAYSTACK_SECRET_KEY", ...Object.keys(PLANS)]) delete process.env[k];
  resetEnvCacheForTesting();
  await ctx.close();
});

const send = (event: string, data: unknown, secret = SECRET) => {
  const body = JSON.stringify({ event, data });
  return POST(new Request("http://localhost/api/billing/webhook", { method: "POST", body, headers: { "x-paystack-signature": createHmac("sha512", secret).update(body).digest("hex") } }));
};
let n = 0;
const charge = (u: { id: string; email: string }, plan: string, amount: number, extra: object = {}) => ({
  status: "success",
  reference: `ref${++n}`,
  amount,
  currency: "NGN",
  paid_at: new Date().toISOString(),
  customer: { customer_code: `CUS_${u.id.slice(0, 6)}`, email: u.email },
  plan: { plan_code: plan },
  metadata: { user_id: u.id },
  ...extra,
});
const created = (u: { id: string; email: string }, plan: string, code: string) => ({
  subscription_code: code,
  email_token: `tok_${code}`,
  customer: { customer_code: `CUS_${u.id.slice(0, 6)}`, email: u.email },
  plan: { plan_code: plan },
});
const planOf = async (id: string) => (await getProfile(id))!.plan;

describe("payments", () => {
  it("turns the plan on once, however many times Paystack says so", async () => {
    const u = await createUser(ctx);
    const c = charge(u, "PLN_fm", 150_000);
    expect((await send("charge.success", c)).status).toBe(200);
    expect(await planOf(u.id)).toBe("family");
    const first = (await getSubscription(u.id))!.currentPeriodEnd;
    expect((await send("charge.success", c)).status).toBe(200);
    expect((await getSubscription(u.id))!.currentPeriodEnd).toEqual(first);
  });

  it("refuses forged messages, short payments, other currencies and unknown plans", async () => {
    const u = await createUser(ctx);
    expect((await send("charge.success", charge(u, "PLN_fm", 150_000), "wrong")).status).toBe(401);
    const unsigned = await POST(new Request("http://localhost/x", { method: "POST", body: "{}" }));
    expect(unsigned.status).toBe(401);
    await send("charge.success", charge(u, "PLN_ly", 150_000));
    await send("charge.success", charge(u, "PLN_fm", 150_000, { currency: "KES" }));
    await send("charge.success", charge(u, "PLN_other", 9_000_000));
    await send("charge.success", charge(u, "PLN_fm", 150_000, { status: "failed" }));
    expect(await planOf(u.id)).toBe("free");
  });

  it("works when the subscription is announced before the payment", async () => {
    const u = await createUser(ctx);
    await send("subscription.create", created(u, "PLN_fy", "SUB_early"));
    expect(await planOf(u.id)).toBe("free");
    await send("charge.success", charge(u, "PLN_fy", 1_500_000));
    expect(await planOf(u.id)).toBe("family");
    const s = (await getSubscription(u.id))!;
    expect(s).toMatchObject({ subscriptionCode: "SUB_early", billing: "yearly", status: "active" });
    expect(s.emailTokenEncrypted).not.toContain("tok_SUB_early");
  });

  it("an upgrade stops the old subscription, and its ending doesn't touch the new one", async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : null });
      return Response.json({ status: true, data: {} });
    });
    const u = await createUser(ctx);
    await send("charge.success", charge(u, "PLN_fm", 150_000));
    await send("subscription.create", created(u, "PLN_fm", "SUB_old"));
    await send("charge.success", charge(u, "PLN_lm", 400_000));
    await send("subscription.create", created(u, "PLN_lm", "SUB_new"));
    expect(calls).toEqual([{ url: "https://api.paystack.co/subscription/disable", body: { code: "SUB_old", token: "tok_SUB_old" } }]);
    await send("subscription.disable", { subscription_code: "SUB_old" });
    expect(await planOf(u.id)).toBe("legacy");
    expect((await getSubscription(u.id))!.status).toBe("active");
  });

  it("cancelling keeps the plan until the paid time ends, then moves to Free and deletes nothing", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ status: true, data: {} }));
    const u = await createUser(ctx);
    await send("charge.success", charge(u, "PLN_fm", 150_000));
    await expect(cancelPlan(u.id)).rejects.toThrow(/still setting up/);
    await send("subscription.create", created(u, "PLN_fm", "SUB_c"));
    await createLetter(u.id, "family", { title: "One", body: "1", to: "all" });
    await createLetter(u.id, "family", { title: "Two", body: "2", to: "all" });
    const end = await cancelPlan(u.id);
    await expect(cancelPlan(u.id)).rejects.toThrow(/don't have a plan/);
    expect(await planOf(u.id)).toBe("family");
    expect(await endLapsedSubscriptions(new Date(end.getTime() + 3 * 86400_000), u.id)).toBe(0);
    expect(await endLapsedSubscriptions(new Date(end.getTime() + 8 * 86400_000), u.id)).toBe(1);
    expect(await planOf(u.id)).toBe("free");
    expect(await listLetters(u.id)).toHaveLength(2);
    expect(ctx.outbox.outbox.some((m) => m.to === u.email && m.subject?.includes("plan has ended"))).toBe(true);
    expect(await endLapsedSubscriptions(new Date(end.getTime() + 9 * 86400_000), u.id)).toBe(0);
  });

  it("a failed renewal warns the owner and keeps the plan meanwhile", async () => {
    const u = await createUser(ctx);
    await send("charge.success", charge(u, "PLN_fm", 150_000));
    await send("subscription.create", created(u, "PLN_fm", "SUB_f"));
    await send("invoice.payment_failed", { subscription: { subscription_code: "SUB_f" } });
    expect((await getSubscription(u.id))!.status).toBe("past_due");
    expect(await planOf(u.id)).toBe("family");
    expect(ctx.outbox.outbox.some((m) => m.to === u.email && m.subject?.includes("payment didn't go through"))).toBe(true);
    await send("charge.success", charge(u, "PLN_fm", 150_000));
    expect((await getSubscription(u.id))!.status).toBe("active");
  });

  it("someone else's payment reference can't be claimed", async () => {
    const payer = await createUser(ctx);
    const thief = await createUser(ctx);
    const c = charge(payer, "PLN_fm", 150_000);
    vi.stubGlobal("fetch", async () => Response.json({ status: true, data: c }));
    expect(await confirmCheckout(thief.id, c.reference)).toBe(false);
    expect(await planOf(thief.id)).toBe("free");
    expect(await confirmCheckout(payer.id, c.reference)).toBe(true);
    expect(await planOf(payer.id)).toBe("family");
    expect(await confirmCheckout(payer.id, "../../customer")).toBe(false);
  });

  it("starts a checkout with the right price and plan, but not for a plan you already have", async () => {
    let sent: Record<string, unknown> = {};
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return Response.json({ status: true, data: { authorization_url: "https://checkout.paystack.com/abc", reference: "r" } });
    });
    const u = await createUser(ctx);
    const who = { userId: u.id, email: u.email };
    expect(await startCheckout(who, "legacy", "yearly")).toBe("https://checkout.paystack.com/abc");
    expect(sent).toMatchObject({ amount: 4_000_000, plan: "PLN_ly", currency: "NGN", metadata: { user_id: u.id } });
    await send("charge.success", charge(u, "PLN_ly", 4_000_000));
    await expect(startCheckout(who, "legacy", "yearly")).rejects.toThrow(/already on this plan/);
  });

  it("an older payment arriving late doesn't shorten the time already paid for", async () => {
    const u = await createUser(ctx);
    await send("charge.success", charge(u, "PLN_fm", 150_000));
    const before = (await getSubscription(u.id))!.currentPeriodEnd;
    await send("charge.success", charge(u, "PLN_fm", 150_000, { paid_at: "2026-01-01T00:00:00Z" }));
    expect((await ctx.db.select().from(subscriptions).where(eq(subscriptions.userId, u.id)))[0]!.currentPeriodEnd).toEqual(before);
    expect(await applyPaymentEvent({ type: "paid", key: "k", reference: "k", paidAt: new Date(), plan: "family", billing: "monthly", userId: null, email: "nobody@example.com", customerCode: "CUS_none" })).toBe("unknown_owner");
  });

  it("stays switched off until the key is there", async () => {
    delete process.env.PAYSTACK_SECRET_KEY;
    resetEnvCacheForTesting();
    expect(getPayments()).toBeNull();
    expect(getCapabilities().payments).toBe(false);
    expect((await send("charge.success", {})).status).toBe(404);
    expect(planFeatures("family", { payments: false, sms: true, whatsapp: false })).toMatchObject({ comingSoon: ["WhatsApp check-ins"] });
  });
});

/** An account shared with another product: Paystack tells that product about changes, never us. */
describe("payments on a shared Paystack account", () => {
  type Row = { [key: string]: unknown; plan_code?: string; name?: string; reference?: string; status?: string; subscription_code?: string; plan?: { plan_code: string } };
  let plans: Row[], charges: Row[], subs: Row[], stopped: string[];
  let owner: { id: string; email: string };
  const HOUR = 3600_000;

  beforeEach(async () => {
    for (const k of Object.keys(PLANS)) delete process.env[k];
    process.env.PAYSTACK_SECRET_KEY = `sk_test_${++n}`;
    resetEnvCacheForTesting();
    owner = await createUser(ctx);
    [charges, subs, stopped] = [[], [], []];
    plans = [{ name: "Other product monthly", plan_code: "PLN_other", amount: 150_000, interval: "monthly", currency: "NGN" }];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const path = url.replace("https://api.paystack.co", "");
      const body = init.body ? JSON.parse(String(init.body)) : null;
      const answer = (data: unknown) => Response.json({ status: true, data });
      if (path === "/plan") {
        plans.push({ ...body, plan_code: `PLN_${plans.length}` });
        return answer(plans.at(-1));
      }
      if (path.startsWith("/plan?")) return answer(plans);
      if (path === "/transaction/initialize") {
        const reference = `shared${++n}`;
        charges.push({ ...charge(owner, body.plan, body.amount), reference, status: "abandoned" });
        return answer({ authorization_url: "https://checkout.paystack.com/x", reference });
      }
      if (path.startsWith("/transaction/verify/")) return answer(charges.find((c) => path.endsWith(String(c.reference))));
      if (path.startsWith("/customer/")) return answer({ id: 7 });
      if (path.startsWith("/transaction?customer=7")) return answer(charges.filter((c) => c.status === "success"));
      if (path.startsWith("/subscription?customer=7")) return answer(subs);
      if (path === "/subscription/disable") {
        stopped.push(body.code);
        subs.find((s) => s.subscription_code === body.code)!.status = "non-renewing";
        return answer({});
      }
      throw new Error(`unexpected ${path}`);
    });
  });
  const who = () => ({ userId: owner.id, email: owner.email });
  const pay = (at = new Date()) => {
    const c = charges.at(-1)!;
    Object.assign(c, { status: "success", paid_at: at.toISOString() });
    subs.push({ ...created(owner, c.plan!.plan_code, `SUB_${++n}`), status: "active", createdAt: at.toISOString() });
    return c.reference as string;
  };

  it("makes a plan once, and never uses another product's plan", async () => {
    await startCheckout(who(), "family", "monthly");
    await startCheckout(who(), "family", "monthly");
    expect(plans.map((p) => p.name)).toEqual(["Other product monthly", "MyWillApp Family monthly"]);
    charges.push({ ...charge(owner, "PLN_other", 150_000), reference: "theirs" });
    expect(await confirmCheckout(owner.id, "theirs")).toBe(false);
  });

  it("counts a payment even if the browser never comes back, and can cancel it", async () => {
    await startCheckout(who(), "family", "monthly");
    await checkPayments(new Date(), owner.id);
    expect(await planOf(owner.id)).toBe("free");
    pay();
    await checkPayments(new Date(), owner.id);
    expect(await planOf(owner.id)).toBe("family");
    expect(await ctx.db.select().from(checkouts).where(eq(checkouts.userId, owner.id))).toEqual([]);
    await cancelPlan(owner.id);
    expect(stopped).toEqual([subs[0]!.subscription_code]);
  });

  it("forgets a payment page nobody used after three days", async () => {
    await startCheckout(who(), "family", "monthly");
    await checkPayments(new Date(Date.now() + 80 * HOUR), owner.id);
    expect(await ctx.db.select().from(checkouts).where(eq(checkouts.userId, owner.id))).toEqual([]);
  });

  it("notices renewals, a failed payment and a cancellation made at Paystack", async () => {
    await startCheckout(who(), "family", "monthly");
    const start = new Date(Date.now() - 31 * 24 * HOUR);
    await confirmCheckout(owner.id, pay(start));
    subs[0]!.status = "attention";
    await checkPayments(new Date(), owner.id);
    await checkPayments(new Date(), owner.id);
    expect((await getSubscription(owner.id))!.status).toBe("past_due");
    expect(ctx.outbox.outbox.filter((m) => m.to === owner.email && m.subject?.includes("payment didn't go through"))).toHaveLength(1);
    subs[0]!.status = "active";
    charges.push({ ...charge(owner, plans[1]!.plan_code!, 150_000), metadata: null });
    await checkPayments(new Date(), owner.id);
    const renewed = (await getSubscription(owner.id))!;
    expect(renewed.status).toBe("active");
    expect(renewed.currentPeriodEnd.getTime()).toBeGreaterThan(Date.now() + 27 * 24 * HOUR);
    subs[0]!.status = "cancelled";
    await checkPayments(renewed.currentPeriodEnd, owner.id);
    expect((await getSubscription(owner.id))!.status).toBe("ended");
  });

  it("an upgrade stops the old plan, and the old plan never comes back", async () => {
    await startCheckout(who(), "family", "monthly");
    await confirmCheckout(owner.id, pay(new Date(Date.now() - 2 * HOUR)));
    const old = subs[0]!.subscription_code;
    await startCheckout(who(), "legacy", "monthly");
    await confirmCheckout(owner.id, pay());
    await checkPayments(new Date(Date.now() + 40 * 24 * HOUR), owner.id);
    expect(stopped).toEqual([old]);
    expect(await planOf(owner.id)).toBe("legacy");
    expect((await getSubscription(owner.id))!.subscriptionCode).toBe(subs[1]!.subscription_code);
  });
});

it("a month from 31 January is the end of February", () => {
  expect(periodEnd(new Date("2027-01-31T10:00:00Z"), "monthly").toISOString()).toBe("2027-02-28T10:00:00.000Z");
  expect(periodEnd(new Date("2027-03-15T10:00:00Z"), "yearly").toISOString()).toBe("2028-03-15T10:00:00.000Z");
});
