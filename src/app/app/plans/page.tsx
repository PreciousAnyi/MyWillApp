import type { Metadata } from "next";
import { PricingTable } from "@/components/site/pricing-table";
import { requireOnboardedUser } from "@/server/auth/session";
import { joinWaitlistAction } from "../actions";

export const metadata: Metadata = { title: "Plans" };

export default async function PlansPage() {
  const { profile } = await requireOnboardedUser();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold sm:text-4xl">Plans</h1>
        <p className="mt-1 text-[15px] text-muted">More trusted people, SMS reminders and document uploads.</p>
      </div>
      <PricingTable mode="app" currentPlan={profile.plan} onUpgrade={joinWaitlistAction} />
    </div>
  );
}
