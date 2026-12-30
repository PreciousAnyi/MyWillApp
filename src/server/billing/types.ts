import type { PlanId } from "@/config/plans";

export type BillingInterval = "monthly" | "yearly";
export type PaidPlan = Exclude<PlanId, "free">;

export interface CheckoutSession {
  url: string;
  reference: string;
}

/** A payment event, already checked for authenticity. */
export type PaymentEvent =
  | { type: "paid"; key: string; reference: string; paidAt: Date; plan: PaidPlan; billing: BillingInterval; userId: string | null; email: string; customerCode: string }
  | { type: "subscribed"; key: string; subscriptionCode: string; emailToken: string; customerCode: string; email: string; plan: PaidPlan; billing: BillingInterval }
  | { type: "not_renewing" | "ended" | "payment_failed"; key: string; subscriptionCode: string };

/** What the provider knows about one customer and our plans, oldest payment first. */
export interface CustomerHistory {
  payments: Array<Extract<PaymentEvent, { type: "paid" }>>;
  subscriptions: Array<{ code: string; emailToken: string; status: string; plan: PaidPlan; billing: BillingInterval; email: string; startedAt: Date }>;
}

export interface PaymentProvider {
  readonly name: string;
  createCheckout(input: { userId: string; email: string; plan: PaidPlan; billing: BillingInterval; callbackUrl: string }): Promise<CheckoutSession>;
  /** Asks the provider whether a payment really went through. */
  verifyPayment(reference: string): Promise<PaymentEvent | null>;
  /** Throws InvalidSignatureError if it wasn't sent by the provider. Null means "genuine, but nothing for us to do". */
  parseWebhook(rawBody: string, signature: string | null): Promise<PaymentEvent | null>;
  history(customerCode: string): Promise<CustomerHistory>;
  cancelSubscription(subscriptionCode: string, emailToken: string): Promise<void>;
}

export class InvalidSignatureError extends Error {}
