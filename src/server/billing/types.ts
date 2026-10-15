import type { PlanId } from "@/config/plans";

export type BillingInterval = "monthly" | "yearly";

export interface CheckoutSession {
  url: string;
  reference: string;
}

export interface PaymentProvider {
  readonly name: string;
  createCheckout(input: { userId: string; email: string; plan: Exclude<PlanId, "free">; interval: BillingInterval }): Promise<CheckoutSession>;
  parseWebhook(rawBody: string, signature: string | null): Promise<{ type: string; reference: string; userId?: string } | null>;
  cancelSubscription(subscriptionCode: string): Promise<void>;
}
