import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LegalDisclaimer } from "@/components/brand/disclaimers";
import { Card } from "@/components/ui/card";
import { brand } from "@/config/brand";
import { requireUser } from "@/server/auth/session";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Welcome" };

export default async function OnboardingPage() {
  const { profile } = await requireUser();
  if (profile.disclaimerAcceptedAt) redirect("/app");
  return (
    <div className="mx-auto max-w-xl">
      <Card className="p-6 sm:p-8">
        <h1 className="text-3xl font-semibold">Welcome to {brand.name}</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-muted">
          You&apos;re about to create a private list of where your assets are, so the people you trust can find them one day. Before we start, one important thing:
        </p>
        <LegalDisclaimer className="mt-5" />
        <ul className="mt-5 space-y-2 text-[15px] leading-relaxed">
          <li>• Your list stays private. Nobody sees it unless you stop responding to check-ins and your trusted people are verified.</li>
          <li>• We never ask for PINs, passwords, card numbers, BVN or NIN.</li>
          <li>• We&apos;ll check in on you every 90 days by default. You can change this.</li>
        </ul>
        <OnboardingForm />
      </Card>
    </div>
  );
}
