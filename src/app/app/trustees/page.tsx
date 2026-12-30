import type { Metadata } from "next";
import { Notice } from "@/components/ui/card";
import { getPlan } from "@/config/plans";
import { formatDate } from "@/lib/format";
import { requireOnboardedUser } from "@/server/auth/session";
import { listTrustees } from "@/server/data/trustees";
import { TrusteesManager } from "./trustees-manager";

export const metadata: Metadata = { title: "Trusted people" };

export default async function TrusteesPage() {
  const { profile } = await requireOnboardedUser();
  const trustees = await listTrustees(profile.userId);
  const plan = getPlan(profile.plan);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold sm:text-4xl">Trusted people</h1>
        <p className="mt-1 max-w-xl text-[15px] text-muted">
          The people we&apos;ll contact if you stop responding. They see nothing today. If you like, we can ask whether they&apos;re willing, without saying what you&apos;ve recorded.
        </p>
      </div>
      <Notice tone="info">
        <strong>Beneficiaries</strong> can view your list after verification. <strong>Verifiers</strong> help confirm you can no longer respond but never see your list. One person can be both.
        {trustees.length >= 2 && " Because you have two or more people, at least two must confirm before anything is released."}
      </Notice>
      <TrusteesManager
        trustees={trustees.map((t) => ({ id: t.id, fullName: t.fullName, relationship: t.relationship, phoneE164: t.phoneE164, email: t.email ?? "", role: t.role, inviteStatus: t.inviteStatus, invitedAt: t.invitedAt ? formatDate(t.invitedAt) : null }))}
        maxTrustees={plan.maxTrustees}
        planName={plan.name}
        emailRequired={profile.plan === "free"}
      />
    </div>
  );
}
