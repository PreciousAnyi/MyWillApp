import type { PlanId } from "@/config/plans";

export type BillingInterval = "monthly" | "yearly";

export interface CheckoutSession {
  /** Where to send the user to pay */
  url: string;
  reference: string;
}

/**
 * Payment gateway abstraction. No gateway is live yet: "Upgrade" buttons add the
 * user to the waitlist instead. See paystack.ts for the planned implementation.
 */
export interface PaymentProvider {
  readonly name: string;
  createCheckout(input: { userId: string; email: string; plan: Exclude<PlanId, "free">; interval: BillingInterval }): Promise<CheckoutSession>;
  /** Verifies a webhook signature and returns the event, or null if invalid. */
  parseWebhook(rawBody: string, signature: string | null): Promise<{ type: string; reference: string; userId?: string } | null>;
  cancelSubscription(subscriptionCode: string): Promise<void>;
}
