import type { Metadata } from "next";
import { PricingTable } from "@/components/site/pricing-table";
import { Notice } from "@/components/ui/card";
import { getPlan } from "@/config/plans";
import { requireOnboardedUser } from "@/server/auth/session";
import { confirmCheckout, getSubscription } from "@/server/billing/subscriptions";
import { getCapabilities } from "@/server/capabilities";
import { getProfile } from "@/server/data/profiles";
import { logger } from "@/server/logger";
import { upgradeAction } from "../actions";
import { SubscriptionCard } from "./subscription-card";

export const metadata: Metadata = { title: "Plans" };

export default async function PlansPage({ searchParams }: { searchParams: Promise<{ reference?: string }> }) {
  const { profile } = await requireOnboardedUser();
  const { reference } = await searchParams;
  const caps = getCapabilities();

  let paid: boolean | null = null;
  if (reference && caps.payments) {
    try {
      paid = await confirmCheckout(profile.userId, reference);
    } catch (err) {
      logger.error({ err }, "could not confirm a payment");
      paid = false;
    }
  }
  const [fresh, sub] = await Promise.all([getProfile(profile.userId), getSubscription(profile.userId)]);
  const plan = fresh?.plan ?? profile.plan;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold sm:text-4xl">Plans</h1>
        <p className="mt-1 text-[15px] text-muted">More trusted people, unlimited assets and letters, and document uploads.</p>
      </div>
      {paid === true && (
        <Notice tone="success" title={`Welcome to ${getPlan(plan).name}`}>
          Your payment went through and your plan is active. Paystack has emailed you a receipt.
        </Notice>
      )}
      {paid === false && (
        <Notice tone="warning" title="We haven&apos;t confirmed your payment yet">
          If you finished paying, this can take a few minutes. Refresh this page shortly. If you closed the payment page early, you haven&apos;t been charged.
        </Notice>
      )}
      {sub && plan !== "free" && <SubscriptionCard planName={getPlan(sub.plan).name} billing={sub.billing} status={sub.status} periodEnd={sub.currentPeriodEnd} />}
      <PricingTable mode="app" currentPlan={plan} onUpgrade={upgradeAction} caps={caps} />
    </div>
  );
}
