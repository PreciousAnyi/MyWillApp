import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { PLANS } from "@/config/plans";
import { getEnv } from "@/env";
import { paymentsReady } from "../capabilities";
import { logger } from "../logger";
import { InvalidSignatureError, type BillingInterval, type CheckoutSession, type PaidPlan, type PaymentEvent, type PaymentProvider } from "./types";

/**
 * Paystack subscriptions (https://paystack.com/docs/payments/subscriptions).
 *
 * In the Paystack dashboard create four Plans with exactly these prices, and put their codes in the env:
 *   Family monthly ₦1,500, Family yearly ₦15,000, Legacy monthly ₦4,000, Legacy yearly ₦40,000
 * and set the webhook URL to https://YOUR-DOMAIN/api/billing/webhook.
 */
const API = "https://api.paystack.co";

const customer = z.object({ customer_code: z.string(), email: z.string() });
const planRef = z.object({ plan_code: z.string().optional() }).nullish().or(z.string());

const chargeSchema = z.object({
  status: z.string(),
  reference: z.string(),
  amount: z.number(),
  currency: z.string(),
  paid_at: z.string().nullish(),
  customer,
  plan: planRef,
  plan_object: planRef.optional(),
  metadata: z.unknown(),
});

const subscriptionSchema = z.object({
  subscription_code: z.string(),
  email_token: z.string(),
  customer,
  plan: z.object({ plan_code: z.string() }),
});

export function priceNgn(plan: PaidPlan, billing: BillingInterval): number {
  return billing === "yearly" ? PLANS[plan].yearlyNgn : PLANS[plan].monthlyNgn;
}

function planCodes(): Array<{ code: string; plan: PaidPlan; billing: BillingInterval }> {
  const env = getEnv();
  return [
    { code: env.PAYSTACK_PLAN_FAMILY_MONTHLY, plan: "family", billing: "monthly" },
    { code: env.PAYSTACK_PLAN_FAMILY_YEARLY, plan: "family", billing: "yearly" },
    { code: env.PAYSTACK_PLAN_LEGACY_MONTHLY, plan: "legacy", billing: "monthly" },
    { code: env.PAYSTACK_PLAN_LEGACY_YEARLY, plan: "legacy", billing: "yearly" },
  ].filter((p): p is { code: string; plan: PaidPlan; billing: BillingInterval } => Boolean(p.code));
}

function userIdFrom(metadata: unknown): string | null {
  let m = metadata;
  if (typeof m === "string") {
    try {
      m = JSON.parse(m);
    } catch {
      return null;
    }
  }
  const id = m && typeof m === "object" ? (m as Record<string, unknown>).user_id : null;
  return typeof id === "string" ? id : null;
}

function codeOf(p: z.infer<typeof planRef> | undefined): string | undefined {
  return typeof p === "string" ? p : p?.plan_code;
}

function toPaid(data: unknown): PaymentEvent | null {
  const parsed = chargeSchema.safeParse(data);
  if (!parsed.success) return null;
  const c = parsed.data;
  if (c.status !== "success") return null;
  const code = codeOf(c.plan) || codeOf(c.plan_object);
  const match = planCodes().find((p) => p.code === code);
  if (!match) return null;
  if (c.currency !== "NGN" || c.amount < priceNgn(match.plan, match.billing) * 100) {
    logger.error({ reference: c.reference, plan: match.plan }, "payment amount doesn't match the plan; ignored");
    return null;
  }
  return {
    type: "paid",
    key: `paid:${c.reference}`,
    reference: c.reference,
    paidAt: c.paid_at ? new Date(c.paid_at) : new Date(),
    plan: match.plan,
    billing: match.billing,
    userId: userIdFrom(c.metadata),
    email: c.customer.email.toLowerCase(),
    customerCode: c.customer.customer_code,
  };
}

export class PaystackPaymentProvider implements PaymentProvider {
  readonly name = "paystack";

  constructor(private readonly secret: string) {}

  private async call(path: string, body?: unknown): Promise<unknown> {
    const res = await fetch(`${API}${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${this.secret}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: unknown } | null;
    if (!res.ok || !json?.status) throw new Error(`Paystack ${res.status}: ${json?.message ?? "no answer"}`.slice(0, 200));
    return json.data;
  }

  async createCheckout(input: { userId: string; email: string; plan: PaidPlan; billing: BillingInterval; callbackUrl: string }): Promise<CheckoutSession> {
    const code = planCodes().find((p) => p.plan === input.plan && p.billing === input.billing)?.code;
    if (!code) throw new Error("No Paystack plan is set up for this choice");
    const data = z.object({ authorization_url: z.url(), reference: z.string() }).parse(
      await this.call("/transaction/initialize", {
        email: input.email,
        amount: priceNgn(input.plan, input.billing) * 100,
        currency: "NGN",
        plan: code,
        callback_url: input.callbackUrl,
        metadata: { user_id: input.userId },
      }),
    );
    return { url: data.authorization_url, reference: data.reference };
  }

  async verifyPayment(reference: string): Promise<PaymentEvent | null> {
    if (!/^[\w.=-]{1,100}$/.test(reference)) return null;
    return toPaid(await this.call(`/transaction/verify/${encodeURIComponent(reference)}`));
  }

  parseWebhook(rawBody: string, signature: string | null): PaymentEvent | null {
    const expected = createHmac("sha512", this.secret).update(rawBody).digest();
    const given = Buffer.from(signature ?? "", "hex");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new InvalidSignatureError();

    const { event, data } = z.object({ event: z.string(), data: z.unknown() }).parse(JSON.parse(rawBody));
    if (event === "charge.success") return toPaid(data);
    if (event === "subscription.create") {
      const s = subscriptionSchema.safeParse(data);
      const match = s.success ? planCodes().find((p) => p.code === s.data.plan.plan_code) : undefined;
      if (!s.success || !match) return null;
      return {
        type: "subscribed",
        key: `subscribed:${s.data.subscription_code}`,
        subscriptionCode: s.data.subscription_code,
        emailToken: s.data.email_token,
        customerCode: s.data.customer.customer_code,
        email: s.data.customer.email.toLowerCase(),
        plan: match.plan,
        billing: match.billing,
      };
    }
    // These can repeat for one subscription over its life, so the key is the exact message.
    const digest = createHash("sha256").update(rawBody).digest("hex");
    if (event === "subscription.not_renew" || event === "subscription.disable") {
      const s = z.object({ subscription_code: z.string() }).safeParse(data);
      if (!s.success) return null;
      return { type: event === "subscription.disable" ? "ended" : "not_renewing", key: `${event}:${digest}`, subscriptionCode: s.data.subscription_code };
    }
    if (event === "invoice.payment_failed") {
      const s = z.object({ subscription: z.object({ subscription_code: z.string() }) }).safeParse(data);
      return s.success ? { type: "payment_failed", key: `${event}:${digest}`, subscriptionCode: s.data.subscription.subscription_code } : null;
    }
    return null;
  }

  async cancelSubscription(subscriptionCode: string, emailToken: string): Promise<void> {
    await this.call("/subscription/disable", { code: subscriptionCode, token: emailToken });
  }
}

let forTesting: PaymentProvider | undefined;
export function setPaymentsForTesting(p: PaymentProvider | undefined) {
  forTesting = p;
}

/** Null until every Paystack setting is in place. */
export function getPayments(): PaymentProvider | null {
  if (forTesting) return forTesting;
  const env = getEnv();
  return paymentsReady(env) ? new PaystackPaymentProvider(env.PAYSTACK_SECRET_KEY!) : null;
}
