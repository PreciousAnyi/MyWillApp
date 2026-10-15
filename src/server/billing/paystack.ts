import type { PaymentProvider } from "./types";

/**
 * DISABLED. Documented stub for Paystack (https://paystack.com/docs/payments/subscriptions).
 *
 * Plan to go live (see docs/ROADMAP.md):
 *  1. Create Paystack Plans for family/legacy x monthly/yearly (amounts in kobo:
 *     150000, 1500000, 400000, 4000000) and store the plan codes in env.
 *  2. createCheckout: POST https://api.paystack.co/transaction/initialize
 *     { email, amount, plan: <plan_code>, metadata: { userId }, callback_url }
 *     with Authorization: Bearer PAYSTACK_SECRET_KEY -> return data.authorization_url.
 *  3. parseWebhook: verify `x-paystack-signature` = HMAC-SHA512(rawBody, PAYSTACK_SECRET_KEY)
 *     with timingSafeEqual; handle subscription.create, charge.success,
 *     subscription.disable -> update profiles.plan.
 *  4. Add POST /api/billing/webhook that calls parseWebhook and is idempotent on reference.
 */
export class PaystackPaymentProvider implements PaymentProvider {
  readonly name = "paystack";

  async createCheckout(): Promise<never> {
    throw new Error("Payments are coming soon.");
  }

  async parseWebhook(): Promise<null> {
    return null;
  }

  async cancelSubscription(): Promise<void> {
    throw new Error("Payments are coming soon.");
  }
}
