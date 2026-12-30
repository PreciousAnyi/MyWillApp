/** Turns genuine payment events into plans. Safe to run twice with the same event. */
import { and, eq, isNull, lt, ne, or } from "drizzle-orm";
import { getEnv } from "@/env";
import { getPlan } from "@/config/plans";
import { DAY_MS, firstName } from "@/lib/format";
import { audit } from "../audit";
import { decrypt, encrypt } from "../crypto/encryption";
import { getDb, type Db } from "../db";
import { checkouts, paymentEvents, profiles, subscriptions, type Subscription } from "../db/schema";
import { UserFacingError } from "../errors";
import { isUuid } from "../data/files";
import { logger } from "../logger";
import { getMessaging, withRetry } from "../messaging";
import * as templates from "../messaging/templates";
import type { Rendered } from "../messaging/templates";
import { getPayments } from "./paystack";
import type { BillingInterval, PaidPlan, PaymentEvent } from "./types";

/** Paystack retries a failed renewal for a few days. Nobody loses their plan while it does. */
export const LAPSE_GRACE_DAYS = 7;

export function periodEnd(from: Date, billing: BillingInterval): Date {
  const end = new Date(from);
  const day = end.getUTCDate();
  end.setUTCMonth(end.getUTCMonth() + (billing === "yearly" ? 12 : 1));
  if (end.getUTCDate() !== day) end.setUTCDate(0); // 31 Jan + 1 month = 28 Feb, not 3 March
  return end;
}

const plansUrl = () => new URL("/app/plans", getEnv().APP_URL).toString();

async function emailOwner(userId: string, render: (name: string) => Rendered) {
  const p = await getDb().query.profiles.findFirst({ where: eq(profiles.userId, userId) });
  if (!p) return;
  const msg = render(firstName(p.fullName) || "there");
  const r = await withRetry(() => getMessaging().email.sendEmail({ to: p.email, subject: msg.subject, text: msg.text, html: msg.html }));
  if (r.error) logger.warn({ userId }, "billing email failed");
}

async function findOwner(db: Db, e: { userId?: string | null; customerCode: string; email: string }): Promise<string | null> {
  if (e.userId && isUuid(e.userId)) {
    const p = await db.query.profiles.findFirst({ where: eq(profiles.userId, e.userId) });
    if (p) return p.userId;
  }
  const byCustomer = await db.query.subscriptions.findFirst({ where: eq(subscriptions.customerCode, e.customerCode) });
  if (byCustomer) return byCustomer.userId;
  const byEmail = await db.query.profiles.findFirst({ where: eq(profiles.email, e.email) });
  return byEmail?.userId ?? null;
}

export async function applyPaymentEvent(e: PaymentEvent): Promise<"applied" | "repeat" | "unknown_owner"> {
  const db = getDb();
  let replaced: { code: string; token: string } | null = null;
  let failedOwner: Subscription | null = null;

  const outcome = await db.transaction(async (tx) => {
    const fresh = await tx.insert(paymentEvents).values({ key: e.key, type: e.type }).onConflictDoNothing().returning({ id: paymentEvents.id });
    if (fresh.length === 0) return "repeat" as const;
    const now = new Date();

    if (e.type === "paid") {
      const userId = await findOwner(tx, e);
      if (!userId) return "unknown_owner" as const;
      const values = {
        plan: e.plan,
        billing: e.billing,
        status: "active" as const,
        currentPeriodEnd: periodEnd(e.paidAt, e.billing),
        customerCode: e.customerCode,
        lastReference: e.reference,
        updatedAt: now,
      };
      const current = await tx.query.subscriptions.findFirst({ where: eq(subscriptions.userId, userId) });
      if (current && current.currentPeriodEnd > values.currentPeriodEnd && current.plan === e.plan) {
        // An older payment arriving late must not shorten what is already paid for.
        values.currentPeriodEnd = current.currentPeriodEnd;
      }
      await tx.insert(subscriptions).values({ userId, ...values }).onConflictDoUpdate({ target: subscriptions.userId, set: values });
      await tx.update(profiles).set({ plan: e.plan }).where(eq(profiles.userId, userId));
      return "applied" as const;
    }

    if (e.type === "subscribed") {
      const userId = await findOwner(tx, e);
      if (!userId) return "unknown_owner" as const;
      const current = await tx.query.subscriptions.findFirst({ where: eq(subscriptions.userId, userId) });
      if (current?.subscriptionCode && current.subscriptionCode !== e.subscriptionCode && current.emailTokenEncrypted && current.status !== "ended") {
        replaced = { code: current.subscriptionCode, token: decrypt(current.emailTokenEncrypted) };
      }
      const link = {
        customerCode: e.customerCode,
        subscriptionCode: e.subscriptionCode,
        emailTokenEncrypted: encrypt(e.emailToken),
        updatedAt: now,
      };
      // Paystack may announce the subscription before the payment. The payment is what turns the plan on.
      await tx
        .insert(subscriptions)
        .values({ userId, plan: e.plan, billing: e.billing, currentPeriodEnd: now, ...link })
        .onConflictDoUpdate({ target: subscriptions.userId, set: link });
      return "applied" as const;
    }

    const sub = await tx.query.subscriptions.findFirst({ where: eq(subscriptions.subscriptionCode, e.subscriptionCode) });
    // Not found is normal for a subscription that was replaced by an upgrade.
    if (!sub) return "applied" as const;
    const status = e.type === "ended" ? "ended" : e.type === "not_renewing" ? "non_renewing" : "past_due";
    await tx.update(subscriptions).set({ status, updatedAt: now }).where(eq(subscriptions.id, sub.id));
    if (e.type === "payment_failed") failedOwner = sub;
    return "applied" as const;
  });

  if (outcome === "unknown_owner") logger.error({ type: e.type }, "payment event for nobody we know");
  if (replaced) {
    const old = replaced as { code: string; token: string };
    await getPayments()
      ?.cancelSubscription(old.code, old.token)
      .catch((err) => logger.error({ err }, "could not stop the replaced subscription"));
  }
  if (failedOwner) {
    const sub = failedOwner as Subscription;
    await emailOwner(sub.userId, (name) => templates.paymentFailed({ name, planName: getPlan(sub.plan).name, url: plansUrl() }));
  }
  return outcome;
}

export async function startCheckout(user: { userId: string; email: string }, plan: PaidPlan, billing: BillingInterval): Promise<string> {
  const payments = getPayments();
  if (!payments) throw new UserFacingError("Payments aren't open yet.");
  const sub = await getSubscription(user.userId);
  if (sub?.plan === plan && sub.billing === billing && sub.status === "active" && sub.currentPeriodEnd > new Date()) {
    throw new UserFacingError("You're already on this plan.");
  }
  const { url, reference } = await payments.createCheckout({ ...user, plan, billing, callbackUrl: plansUrl() });
  await getDb().insert(checkouts).values({ reference, userId: user.userId }).onConflictDoNothing();
  return url;
}

/** When someone returns from Paystack. */
export async function confirmCheckout(userId: string, reference: string): Promise<boolean> {
  const e = await getPayments()?.verifyPayment(reference);
  if (!e || e.type !== "paid" || e.userId !== userId) return false;
  await applyPaymentEvent(e);
  await getDb().delete(checkouts).where(eq(checkouts.reference, reference));
  // Links the subscription, which is needed to cancel. If Paystack isn't ready yet, the hourly check does it.
  const sub = await getSubscription(userId);
  if (sub && !sub.subscriptionCode) await syncSubscription(sub).catch((err) => logger.warn({ err, userId }, "subscription not linked yet"));
  return true;
}

const PAYSTACK_STATUS = { "non-renewing": "not_renewing", attention: "payment_failed", cancelled: "ended", completed: "ended" } as const;
const STORED_STATUS = { not_renewing: "non_renewing", payment_failed: "past_due", ended: "ended" } as const;

/** Asks Paystack about renewals, failed payments and cancellations for one person. */
async function syncSubscription(sub: Subscription): Promise<void> {
  const payments = getPayments();
  if (!payments || !sub.customerCode) return;
  const customerCode = sub.customerCode;
  const history = await payments.history(customerCode);
  // Only what came after the last payment we counted, so an old plan can't come back.
  const last = history.payments.findIndex((p) => p.reference === sub.lastReference);
  for (const payment of history.payments.slice(last + 1)) await applyPaymentEvent({ ...payment, userId: sub.userId });

  const live = history.subscriptions.filter((s) => ["active", "attention", "non-renewing"].includes(s.status)).sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
  const newest = live[0];
  if (newest && newest.code !== sub.subscriptionCode) {
    // This also stops the subscription it replaces.
    await applyPaymentEvent({ type: "subscribed", key: `subscribed:${newest.code}`, subscriptionCode: newest.code, emailToken: newest.emailToken, customerCode, email: newest.email, plan: newest.plan, billing: newest.billing });
  }
  // Nobody may pay for two plans at once.
  for (const extra of live.slice(1).filter((s) => s.status !== "non-renewing" && s.code !== sub.subscriptionCode)) {
    await payments.cancelSubscription(extra.code, extra.emailToken).catch((err) => logger.error({ err }, "could not stop an extra subscription"));
  }
  const tracked = newest ?? history.subscriptions.find((s) => s.code === sub.subscriptionCode);
  const type = tracked && PAYSTACK_STATUS[tracked.status as keyof typeof PAYSTACK_STATUS];
  if (!tracked || !type) return;
  const stored = await getSubscription(sub.userId);
  if (stored && stored.status !== STORED_STATUS[type]) {
    await applyPaymentEvent({ type, key: `${type}:${tracked.code}:${stored.currentPeriodEnd.toISOString()}`, subscriptionCode: tracked.code });
  }
}

/** Every hour: finishes payments whose browser never came back, and looks at plans that are due or not fully set up. */
export async function checkPayments(now: Date, onlyUserId?: string): Promise<void> {
  const payments = getPayments();
  if (!payments) return;
  const db = getDb();
  const open = await db.select().from(checkouts).where(onlyUserId ? eq(checkouts.userId, onlyUserId) : undefined);
  for (const { reference, userId, createdAt } of open) {
    try {
      const paid = await confirmCheckout(userId, reference);
      if (!paid && createdAt < new Date(now.getTime() - 3 * DAY_MS)) await db.delete(checkouts).where(eq(checkouts.reference, reference));
    } catch (err) {
      logger.warn({ err, userId }, "could not check a payment");
      // A page that was never opened has no payment to find.
      if (createdAt < new Date(now.getTime() - 3 * DAY_MS)) await db.delete(checkouts).where(eq(checkouts.reference, reference));
    }
  }
  const due = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        ne(subscriptions.status, "ended"),
        or(isNull(subscriptions.subscriptionCode), lt(subscriptions.currentPeriodEnd, new Date(now.getTime() + DAY_MS))),
        onlyUserId ? eq(subscriptions.userId, onlyUserId) : undefined,
      ),
    );
  for (const sub of due) {
    await syncSubscription(sub).catch((err) => logger.warn({ err, userId: sub.userId }, "could not check a subscription"));
  }
}

export async function getSubscription(userId: string): Promise<Subscription | null> {
  return (await getDb().query.subscriptions.findFirst({ where: eq(subscriptions.userId, userId) })) ?? null;
}

/** Stops future charges. The plan stays until the time already paid for runs out. */
export async function cancelPlan(userId: string): Promise<Date> {
  let sub = await getSubscription(userId);
  if (sub && !sub.subscriptionCode) {
    await syncSubscription(sub).catch((err) => logger.warn({ err, userId }, "could not check a subscription"));
    sub = await getSubscription(userId);
  }
  if (!sub || sub.status === "ended" || sub.status === "non_renewing") throw new UserFacingError("You don't have a plan to cancel.");
  const payments = getPayments();
  if (!payments || !sub.subscriptionCode || !sub.emailTokenEncrypted) {
    throw new UserFacingError("We're still setting up your subscription. Please try again in a few minutes, or contact support.");
  }
  await payments.cancelSubscription(sub.subscriptionCode, decrypt(sub.emailTokenEncrypted));
  await getDb().update(subscriptions).set({ status: "non_renewing", updatedAt: new Date() }).where(eq(subscriptions.id, sub.id));
  await audit(`user:${userId}`, "plan:cancelled", `user:${userId}`, { plan: sub.plan });
  return sub.currentPeriodEnd;
}

/** Moves people to Free once their paid time (plus a few days' grace) is over. Nothing they saved is removed. */
export async function endLapsedSubscriptions(now: Date, onlyUserId?: string): Promise<number> {
  const db = getDb();
  const lapsed = await db
    .select({ sub: subscriptions })
    .from(subscriptions)
    .innerJoin(profiles, eq(profiles.userId, subscriptions.userId))
    .where(
      and(
        lt(subscriptions.currentPeriodEnd, new Date(now.getTime() - LAPSE_GRACE_DAYS * DAY_MS)),
        ne(profiles.plan, "free"),
        onlyUserId ? eq(profiles.userId, onlyUserId) : undefined,
      ),
    );
  for (const { sub } of lapsed) {
    await db.transaction(async (tx) => {
      await tx.update(profiles).set({ plan: "free", channels: ["email"] }).where(eq(profiles.userId, sub.userId));
      await tx.update(subscriptions).set({ status: "ended", updatedAt: now }).where(eq(subscriptions.id, sub.id));
    });
    await audit("system", "plan:ended", `user:${sub.userId}`, { plan: sub.plan });
    await emailOwner(sub.userId, (name) => templates.planEnded({ name, planName: getPlan(sub.plan).name, url: plansUrl() }));
  }
  return lapsed.length;
}
