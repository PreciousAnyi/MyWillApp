import type { Metadata } from "next";
import { LegalDisclaimer } from "@/components/brand/disclaimers";
import { requireOnboardedUser } from "@/server/auth/session";
import { getWishes } from "@/server/data/wishes";
import { WishesForm } from "./wishes-form";

export const metadata: Metadata = { title: "Final wishes" };

export default async function WishesPage() {
  const { profile } = await requireOnboardedUser();
  const wishes = await getWishes(profile.userId);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold sm:text-4xl">Final wishes</h1>
        <p className="mt-1 max-w-xl text-[15px] text-muted">
          It spares your family from guessing at a hard time. Fill in only what matters to you. All your beneficiaries will see this once a release is approved.
        </p>
      </div>
      <LegalDisclaimer />
      <WishesForm defaults={wishes} />
    </div>
  );
}
